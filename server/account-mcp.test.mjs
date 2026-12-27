import test from 'node:test';
import assert from 'node:assert/strict';
import { isClientDocument, redirectAllowed, validRedirect } from './account-mcp-auth.js';
import { accountTools, callAccountTool, handleAccountMcp, pkce, RESOURCE, ORIGIN, SCOPES } from './account-mcp.js';
import { toolsFor } from './account-mcp-call.js';
import { A, B, approve, connect, exchange, fixture, jobId, pending, req, rpc } from './account-mcp-fixture.mjs';
import './account-mcp-areas.test.mjs';
import './account-mcp-mature.test.mjs';

test('OAuth metadata and tool descriptors are explicit about account scopes and writes', async () => {
  const metadata = await handleAccountMcp(req('/.well-known/oauth-protected-resource/mcp'), {});
  assert.equal((await metadata.json()).resource, RESOURCE);
  assert.equal(validRedirect('https://chatgpt.com/callback'), true);
  for (const bad of ['http://chatgpt.com/callback','https://user:pass@chatgpt.com/callback','https://chatgpt.com/callback#fragment','javascript:alert(1)']) assert.equal(validRedirect(bad), false);
  for (const { descriptor, scope } of accountTools) {
    assert.equal(descriptor.inputSchema.additionalProperties, false);
    assert.equal(descriptor.securitySchemes[0].type, scope ? 'oauth2' : 'noauth');
    for (const key of ['readOnlyHint','destructiveHint','openWorldHint']) assert.equal(typeof descriptor.annotations[key], 'boolean');
  }
  assert.equal(accountTools.find(t => t.name === 'riftn_update_profile').descriptor.annotations.destructiveHint, true);
});
test('expanded post controls declare the right access and reject untrusted input', async () => {
  for (const name of ['riftn_quote_post','riftn_edit_post','riftn_delete_post','riftn_post_visibility','riftn_reschedule_post','riftn_create_poll','riftn_vote_poll','riftn_add_post_images']) {
    const entry = accountTools.find(tool => tool.name === name);
    assert.equal(entry.scope, 'dehub:social', name);
    assert.equal(entry.descriptor.inputSchema.additionalProperties, false, name);
  }
  for (const name of ['riftn_post_stats','riftn_best_post_times','riftn_scheduled_posts','riftn_fans_online']) {
    assert.equal(accountTools.find(tool => tool.name === name).scope, 'dehub:read', name);
  }
  assert.equal(accountTools.find(tool => tool.name === 'riftn_poll').scope, null);
  const invalid = await callAccountTool('riftn_reschedule_post', { token_id: '42', scheduled_at: 'yesterday' }, { token: 'one', scopes: SCOPES });
  assert.equal(invalid.isError, true);
  const wrongScope = await callAccountTool('riftn_delete_post', { token_id: '42' }, { token: 'one', scopes: ['dehub:read'] });
  assert.equal(wrongScope.isError, true);
});
test('the feature guide covers the tool catalogue and uses Riftn links for app workflows', async () => {
  const { structuredContent: guide } = await callAccountTool('riftn_features', {}, { scopes: SCOPES });
  const listed = guide.features.flatMap(feature => feature.tools);
  const registered = toolsFor().map(tool => tool.name).filter(name => name !== 'riftn_features');
  assert.deepEqual(listed.sort(), registered.sort());
  for (const { url } of guide.in_app) assert.equal(new URL(url).origin, ORIGIN);
  assert.ok(guide.in_app.some(({ url }) => url === `${ORIGIN}/app/messages`));
  assert.ok(guide.in_app.some(({ url }) => url === `${ORIGIN}/app/wallet`));
});
test('bookmark changes use the authenticated folder routes and retry creation only once', async () => {
  const seen = [];
  const f = fixture((url, init) => {
    seen.push({ url: new URL(url), method: init.method, body: init.body && JSON.parse(init.body), token: new Headers(init.headers).get('Authorization') });
    return Response.json({ status: true, result: { id: 'folder-1' } });
  });
  const social = await connect(f, { scope: 'dehub:social' });
  const read = await connect(f, { scope: 'dehub:read' }, 'two');
  const args = { request_id: jobId, name: 'Watch later' };
  const call = async (name, input, token = social.access_token) => (await (await rpc(f, name, input, token)).json()).result;
  assert.equal((await call('riftn_create_bookmark_folder', args, read.access_token)).isError, true);
  await Promise.all([call('riftn_create_bookmark_folder', args), call('riftn_create_bookmark_folder', args)]);
  assert.equal((await call('riftn_create_bookmark_folder', args)).structuredContent.result.id, 'folder-1');
  assert.equal((await call('riftn_update_bookmark_folder', { folder_id: '.', is_public: true })).isError, true);
  assert.equal((await call('riftn_update_bookmark_folder', { folder_id: 'folder-1' })).isError, true);
  await call('riftn_update_bookmark_folder', { folder_id: 'folder-1', description: '', is_public: false });
  await call('riftn_add_bookmarks', { folder_id: 'folder-1', token_ids: ['42', '43', '42'] });
  await call('riftn_remove_bookmark', { folder_id: 'folder-1', token_id: '42' });
  await call('riftn_delete_bookmark_folder', { folder_id: 'folder-1' });
  await call('riftn_public_playlists', { owner_wallet: A, playlist_id: 'folder-1', cursor: 'a+b' });
  assert.deepEqual(seen.map(row => [row.method, row.url.pathname, row.body, row.token]), [
    ['POST', '/api/bookmark-folders', { name: 'Watch later', isPublic: false }, 'Bearer one'],
    ['PUT', '/api/bookmark-folders/folder-1', { description: '', isPublic: false }, 'Bearer one'],
    ['POST', '/api/bookmark-folders/folder-1/items/bulk', { tokenIds: [42, 43] }, 'Bearer one'],
    ['DELETE', '/api/bookmark-folders/folder-1/items/42', undefined, 'Bearer one'],
    ['DELETE', '/api/bookmark-folders/folder-1', undefined, 'Bearer one'],
    ['GET', `/api/users/${A}/playlists/folder-1`, undefined, null],
    ['POST', '/api/account_info/batch', { addresses: [A] }, null],
  ]);
  assert.equal(seen.at(-2).url.searchParams.get('cursor'), 'a+b');
});
test('custom profile fields can only be set by a connected account with profile access', async () => {
  const f = fixture((url, init) => {
    assert.ok(url.endsWith('/api/profile-fields'));
    assert.equal(init.method, 'PUT');
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer one');
    return Response.json({ result: JSON.parse(init.body).fields });
  });
  const read = await connect(f, { scope: 'dehub:read' }, 'two');
  const owner = await connect(f, { scope: 'dehub:profile' });
  const fields = [{ name: 'Location', value: 'London' }];
  const call = async (input, grant) => (await (await rpc(f, 'riftn_set_profile_fields', input, grant.access_token)).json()).result;
  assert.equal((await call({ fields }, read)).isError, true);
  assert.equal((await call({ fields: Array(5).fill(fields[0]) }, owner)).isError, true);
  assert.deepEqual((await call({ fields }, owner)).structuredContent.fields, fields);
  assert.deepEqual((await call({ fields: [] }, owner)).structuredContent.fields, []);
});
test('notifications and follow requests use the existing Riftn routes and require the correct scopes', async () => {
  const seen = [];
  const f = fixture((url, init) => {
    const path = new URL(url);
    seen.push([init.method, path.pathname + path.search]);
    if (path.pathname === '/api/follow-requests') {
      return Response.json({ items: [{ requestId: 'request-1', user: { username: 'friend', address: B }, requestedAt: '2026-01-01' }] });
    }
    return Response.json({ status: true });
  });
  const read = await connect(f, { scope: 'dehub:read' });
  const full = await connect(f, { scope: 'dehub:read dehub:social' });
  const call = async (name, input, grant) => (await (await rpc(f, name, input, grant.access_token)).json()).result;
  assert.equal((await call('riftn_decide_follow_request', { request_id: 'request-1', decision: 'accept' }, read)).isError, true);
  assert.equal((await call('riftn_decide_all_follow_requests', { decision: 'accept' }, read)).isError, true);
  assert.equal((await call('riftn_set_followed_tag', { tag: 'news', follow: true }, read)).isError, true);
  assert.equal((await call('riftn_set_followed_tag', { tag: '../../news', follow: false }, full)).isError, true);
  assert.equal((await call('riftn_mark_notifications_read', {}, read)).isError, true);
  const requests = await call('riftn_follow_requests', {}, read);
  assert.equal(requests.structuredContent.requests[0].request_id, 'request-1');
  await call('riftn_decide_follow_request', { request_id: 'request-1', decision: 'accept' }, full);
  await call('riftn_decide_all_follow_requests', { decision: 'reject' }, full);
  await call('riftn_followed_tags', {}, read);
  await call('riftn_set_followed_tag', { tag: '#Music', follow: true }, full);
  await call('riftn_set_followed_tag', { tag: '#Música', follow: false }, full);
  await call('riftn_notifications', { category: 'social', unread_only: true, filtered: true }, read);
  await call('riftn_unread_notifications', {}, read);
  await call('riftn_mark_notifications_read', { category: 'social' }, full);
  assert.deepEqual(seen, [
    ['GET', '/api/follow-requests'],
    ['POST', '/api/follow-requests/request-1/accept'],
    ['POST', '/api/follow-requests/reject-all'],
    ['GET', '/api/followed-tags'],
    ['POST', '/api/followed-tags'],
    ['DELETE', '/api/followed-tags/m%C3%BAsica'],
    ['GET', '/api/notification?page=1&limit=20&unreadOnly=true&category=social&filtered=true'],
    ['GET', '/api/notification/unread-count'],
    ['GET', '/api/notification/unread-count'],
    ['POST', '/api/notification/mark-all-read?category=social'],
  ]);
});
test('block and mute tools require newly granted moderation access and use the connected session', async () => {
  const seen = [];
  const f = fixture((url, init) => {
    seen.push([init.method, new URL(url).pathname, init.body && JSON.parse(init.body), new Headers(init.headers).get('Authorization')]);
    return Response.json({ status: true });
  });
  const existing = await connect(f, { scope: 'dehub:read dehub:social' });
  const full = await connect(f, { scope: 'dehub:moderation' }, 'two');
  const call = async (name, input, grant) => (await (await rpc(f, name, input, grant.access_token)).json()).result;
  const denied = await call('riftn_moderation_list', { type: 'mute' }, existing);
  assert.equal(denied.isError, true);
  assert.match(denied._meta['mcp/www_authenticate'][0], /scope="dehub:moderation"/);
  assert.equal((await call('riftn_set_moderation', { target_wallet: B, type: 'block', enabled: true }, full)).isError, true);
  await call('riftn_moderation_list', { type: 'block' }, full);
  await call('riftn_set_moderation', { target_wallet: A, type: 'block', enabled: true }, full);
  await call('riftn_set_moderation', { target_wallet: A, type: 'mute', enabled: false }, full);
  assert.deepEqual(seen, [
    ['GET', '/api/block', undefined, 'Bearer two'],
    ['POST', '/api/block', { address: A }, 'Bearer two'],
    ['DELETE', `/api/mute/${A}`, undefined, 'Bearer two'],
  ]);
});
test('signed-in feed, comments and co-authors go through Riftn access checks', async () => {
  const seen = [];
  const f = fixture((url, init) => {
    const endpoint = new URL(url);
    const token = new Headers(init.headers).get('Authorization');
    seen.push([init.method, endpoint.pathname + endpoint.search, init.body && JSON.parse(init.body), token]);
    if (endpoint.pathname === '/api/nft_info/42' && token !== 'Bearer one') {
      return Response.json({ error: 'Post not available to this viewer' }, { status: 404 });
    }
    return Response.json({ status: true });
  });
  const owner = await connect(f, { scope: 'dehub:read dehub:social' });
  const other = await connect(f, { scope: 'dehub:read' }, 'two');
  const call = async (name, input, grant = owner) => (await (await rpc(f, name, input, grant.access_token)).json()).result;
  assert.notEqual((await call('riftn_read_post_as_me', { token_id: '42' })).isError, true);
  assert.equal((await call('riftn_read_post_as_me', { token_id: '42' }, other)).isError, true);
  await call('riftn_my_feed', { following_only: true });
  assert.equal((await call('riftn_watch_history', { address: B })).isError, true);
  await call('riftn_watch_history', { page: 2 });
  await call('riftn_saved_posts', { page: 2 });
  await call('riftn_edit_comment', { comment_id: '123', content: 'Updated comment' });
  await call('riftn_delete_comment', { comment_id: '123' });
  await call('riftn_coauthors', { token_id: '42' });
  await call('riftn_invite_coauthor', { token_id: '42', user: '@friend' });
  await call('riftn_answer_coauthor_invite', { token_id: '42', accept: false });
  await call('riftn_remove_coauthor', { token_id: '42', target_wallet: B });
  assert.deepEqual(seen, [
    ['GET', '/api/nft_info/42', undefined, 'Bearer one'],
    ['GET', '/api/nft_info/42', undefined, 'Bearer two'],
    ['GET', '/api/feed?page=1&limit=20&sortBy=createdAt&sortOrder=desc&status=all&followingOnly=true', undefined, 'Bearer one'],
    ['GET', `/api/my_watched_nfts?page=2&limit=20&address=${A}`, undefined, 'Bearer one'],
    ['GET', '/api/savedPosts?page=2&limit=20', undefined, 'Bearer one'],
    ['POST', '/api/edit_comment', { commentId: '123', content: 'Updated comment' }, 'Bearer one'],
    ['DELETE', '/api/delete_comment', { commentId: 123 }, 'Bearer one'],
    ['GET', '/api/nft/42/co-authors', undefined, 'Bearer one'],
    ['POST', '/api/nft/42/co-authors', { user: '@friend' }, 'Bearer one'],
    ['POST', '/api/nft/42/co-authors/respond', { accept: false }, 'Bearer one'],
    ['DELETE', `/api/nft/42/co-authors/${B}`, undefined, 'Bearer one'],
  ]);
});
test('post drafts stay private to the connected account and can be edited or deleted', async () => {
  const table = new Map();
  const f = fixture(async (url, init) => {
    const { pathname, searchParams } = new URL(url), mine = new Headers(init.headers).get('x-wallet-address'), is = key => searchParams.get(key)?.slice(3);
    if (pathname.endsWith('/wallet-session')) return Response.json({ wallet: mine, token: 'signed' });
    assert.equal(pathname, '/rest/v1/post_drafts');
    const rows = [...table.values()].filter(row => row.wallet_address === mine && (!is('id') || row.id === is('id'))), body = init.body && JSON.parse(init.body);
    if (init.method === 'POST') { assert.equal(body.wallet_address, mine); table.set(body.id, body); return Response.json([body], { status: 201 }); }
    for (const row of rows) if (init.method === 'PATCH') Object.assign(row, body); else if (init.method === 'DELETE') table.delete(row.id);
    return Response.json(rows);
  });
  const one = await connect(f, { scope: 'dehub:read dehub:social' });
  const two = await connect(f, { scope: 'dehub:read dehub:social' }, 'two');
  const draft_id = '9dbdd100-45bc-4a9c-a8c2-9ea19a933002';
  const save = await (await rpc(f, 'riftn_save_draft', { draft_id, content: 'First', title: 'Keep this title', category: 'Music' }, one.access_token)).json();
  assert.equal(save.result.structuredContent.content, 'First');
  await rpc(f, 'riftn_save_draft', { draft_id, content: 'Edited' }, one.access_token);
  const own = await (await rpc(f, 'riftn_drafts', {}, one.access_token)).json();
  const other = await (await rpc(f, 'riftn_drafts', {}, two.access_token)).json();
  assert.equal(own.result.structuredContent.drafts[0].content, 'Edited');
  assert.equal(own.result.structuredContent.drafts[0].title, 'Keep this title');
  assert.equal(own.result.structuredContent.drafts[0].category, 'Music');
  assert.deepEqual(other.result.structuredContent.drafts, []);
  await rpc(f, 'riftn_delete_draft', { draft_id }, one.access_token);
  assert.deepEqual((await (await rpc(f, 'riftn_drafts', {}, one.access_token)).json()).result.structuredContent.drafts, []);
});
test('a post retry keeps its result without spending a second daily slot', async () => {
  let created = 0;
  const f = fixture(async (url) => {
    if (url.endsWith('/user_mint')) { created++; return Response.json({ result: { createdTokenId: '42' } }); }
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const c = await connect(f, { scope: 'dehub:social' });
  const { DAILY_LIMITS } = await import('./account-mcp.js');
  const before = DAILY_LIMITS.post;
  DAILY_LIMITS.post = 1;
  try {
    const args = { request_id: jobId, content: 'One post' };
    const first = await (await rpc(f, 'riftn_create_post', args, c.access_token)).json();
    const retry = await (await rpc(f, 'riftn_create_post', args, c.access_token)).json();
    assert.equal(first.result.structuredContent.token_id, '42');
    assert.equal(retry.result.structuredContent.token_id, '42');
    assert.equal(created, 1);
    const next = await (await rpc(f, 'riftn_create_post', { request_id: '9dbdd100-45bc-4a9c-a8c2-9ea19a933003', content: 'Another' }, c.access_token)).json();
    assert.match(next.result.structuredContent.error, /Daily limit/);
  } finally { DAILY_LIMITS.post = before; }
});
test('a connected account can publish an inline chat image without an external URL', async () => {
  let upload;
  const f = fixture(async (url, init) => {
    if (url.endsWith('/user_mint')) { upload = init.body; return Response.json({ result: { createdTokenId: '42' } }); }
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const connected = await connect(f, { scope: 'dehub:social' });
  const result = await (await rpc(f, 'riftn_create_post', { request_id: jobId, content: 'Image post', image_data_url: 'data:image/png;base64,iVBORw0KGgo=', media_type: 'image' }, connected.access_token)).json();
  assert.equal(result.result.structuredContent.token_id, '42');
  assert.equal(upload.get('postType'), 'feed-images');
  assert.equal(upload.get('file').type, 'image/png');
});
test('opening /mcp in a browser lands on the connect guide; chat apps still get the MCP reply', async () => {
  const f = fixture();
  const page = await f.service.fetch(req('/mcp', 'GET', undefined, { Accept: 'text/html,application/xhtml+xml' }));
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('Location'), `${ORIGIN}/connect`);
  assert.equal((await f.service.fetch(req('/mcp', 'GET', undefined, { Accept: 'text/event-stream' }))).status, 405);
});
test('anonymous private access returns a linking challenge without calling backend', async () => {
  const f = fixture();
  // Apps show their Connect button for a 401, and only then.
  const response = await rpc(f, 'riftn_account', {});
  assert.equal(response.status, 401);
  const header = response.headers.get('WWW-Authenticate');
  for (const part of [/^Bearer error="invalid_token"/, /resource_metadata="https:\/\/riftn\.com\/\.well-known\/oauth-protected-resource"/, /scope="dehub:read /]) assert.match(header, part);
  assert.match(response.headers.get('Access-Control-Expose-Headers'), /WWW-Authenticate/);
  // ChatGPT reads the same challenge from the result.
  const chat = await f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'riftn_account', arguments: {} } }, { 'User-Agent': 'openai-mcp/1.0.0' }));
  assert.equal(chat.status, 200);
  const { result } = await chat.json();
  assert.equal(result.isError, true);
  assert.match(result._meta['mcp/www_authenticate'][0], /resource_metadata/);
  assert.equal(f.calls.length, 0);
});
test('OAuth validates exact redirect, PKCE, resource, one-use code and returns no underlying session', async () => {
  const f = fixture();
  const flow = await pending(f);
  const altered = new URLSearchParams(flow.params); altered.set('redirect_uri', 'https://evil.example/callback');
  const bad = await f.service.fetch(req('/mcp/oauth/authorize?' + altered));
  assert.equal(bad.status, 400); assert.equal(bad.headers.get('Location'), null);
  const consent = await approve(f, flow);
  const redirect = new URL((await consent.json()).redirect), code = redirect.searchParams.get('code');
  assert.equal((await exchange(f, flow, code, { code_verifier: 'b'.repeat(64) })).status, 400);
  assert.equal((await exchange(f, flow, code, { resource: 'https://other.example/mcp' })).status, 400);
  const response = await exchange(f, flow, code), raw = await response.text();
  assert.equal(response.status, 200); assert.equal(raw.includes('"one"'), false);
  assert.match(JSON.parse(raw).access_token, /^dhm_[a-f0-9]{64}$/);
  assert.equal((await exchange(f, flow, code)).status, 400);
});
test('consent is tied to verified identity and the Riftn browser origin', async () => {
  const f = fixture(), flow = await pending(f);
  const foreign = await f.service.fetch(req('/mcp/oauth/approve', 'POST', { request_id: flow.request_id, approve: true }, { Origin: 'https://evil.example', 'x-dehub-token': 'one' }));
  assert.equal(foreign.status, 403);
  const mismatch = await f.service.fetch(req('/mcp/oauth/approve', 'POST', { request_id: flow.request_id, approve: true }, { Origin: ORIGIN, 'x-dehub-token': 'one', 'x-wallet-address': B }));
  assert.equal(mismatch.status, 403);
  const denied = await approve(f, flow, 'one', false), target = new URL((await denied.json()).redirect);
  assert.equal(target.searchParams.get('error'), 'access_denied');
  assert.equal(target.searchParams.has('code'), false);
});
test('read-only grants cannot update a profile; unknown wallet arguments are rejected', async () => {
  const f = fixture(), connection = await connect(f, { scope: 'dehub:read' });
  const response = await rpc(f, 'riftn_update_profile', { bio: 'New bio' }, connection.access_token);
  assert.equal((await response.json()).result.isError, true);
  const result = await callAccountTool('riftn_creator_library', { wallet: B }, { token: 'one', scopes: SCOPES });
  assert.equal(result.isError, true);
  assert.equal(f.calls.filter(c => !c.url.endsWith('/auth/verify')).length, 0);
});
test('refresh tokens rotate, keep resource binding and cannot outlive grant revocation', async () => {
  const f = fixture(), c = await connect(f);
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.refresh_token, client_id: c.client_id, resource: RESOURCE });
  const refreshed = await f.service.fetch(req('/mcp/oauth/token', 'POST', body.toString()));
  assert.equal(refreshed.status, 200);
  const list = await f.service.fetch(req('/mcp/oauth/connections', 'POST', {}, { Origin: ORIGIN, 'x-dehub-token': 'one' }));
  const connection = (await list.json()).connections[0];
  assert.equal(typeof connection.id, 'string'); assert.equal(connection.token, undefined);
  await f.service.fetch(req('/mcp/oauth/disconnect', 'POST', { id: connection.id }, { Origin: ORIGIN, 'x-dehub-token': 'two' }));
  assert.equal((await f.service.bearer(req('/mcp', 'GET', undefined, { Authorization: `Bearer ${c.access_token}` }))).wallet, A);
  await f.service.fetch(req('/mcp/oauth/disconnect', 'POST', { id: connection.id }, { Origin: ORIGIN, 'x-dehub-token': 'one' }));
  assert.equal((await rpc(f, 'riftn_account', {}, c.access_token)).status, 401);
});
test('invalid bearer credentials fail closed even for public calls', async () => {
  const f = fixture();
  assert.equal((await rpc(f, 'riftn_feed', {}, 'garbage')).status, 401);
  assert.equal(f.calls.length, 0);
});
test('generation uses verified account, original payment guards and deduplicates concurrent retries', async () => {
  let starts = 0;
  const f = fixture((url, init) => {
    if (url.endsWith('/generate-video')) {
      const body = JSON.parse(init.body);
      if (body.predictionId) return Response.json({ status: 'succeeded', videoUrl: 'https://media.example/result.mp4' });
      starts++;
      assert.equal(init.headers['x-dehub-token'], 'one'); assert.equal(init.headers['x-wallet-address'], A);
      assert.equal(body.txHash, 'credits'); assert.equal(body.clientJobId, jobId);
      assert.equal(body.duration, '5s');
      return Response.json({ predictionId: 'trusted-ticket', provider: 'fal', falAppId: 'trusted-app' });
    }
    throw new Error(url);
  });
  const c = await connect(f), other = await connect(f, {}, 'two');
  const args = { request_id: jobId, kind: 'video', model_id: 'kling-3-turbo-standard', prompt: 'A tree in the wind', payment: 'credits', duration_seconds: 5, max_price_dhb: 100 };
  const responses = await Promise.all([rpc(f, 'riftn_generate_content', args, c.access_token), rpc(f, 'riftn_generate_content', args, c.access_token)]);
  assert.equal(starts, 1);
  for (const response of responses) assert.equal((await response.json()).result.isError, undefined);
  const stranger = await rpc(f, 'riftn_generation_status', { job_id: jobId }, other.access_token);
  assert.equal((await stranger.json()).result.isError, true);
  const changed = await rpc(f, 'riftn_generate_content', { ...args, prompt: 'Different prompt' }, c.access_token);
  assert.equal((await changed.json()).result.isError, true); assert.equal(starts, 1);
  const status = await rpc(f, 'riftn_generation_status', { job_id: jobId }, c.access_token);
  assert.equal((await status.json()).result.structuredContent.status, 'succeeded');
});
test('ambiguous generation errors cannot cause a second paid submission', async () => {
  let starts = 0;
  const f = fixture(() => { starts++; throw new Error('Connection lost'); });
  const c = await connect(f), args = { request_id: jobId, kind: 'image', model_id: 'flux-2-pro', prompt: 'A portrait', payment: 'credits', max_price_dhb: 100 };
  for (let i = 0; i < 2; i++) { const response = await rpc(f, 'riftn_generate_content', args, c.access_token); assert.equal((await response.json()).result.isError, true); }
  assert.equal(starts, 1);
});
test('media input rejects arbitrary hosts, credentials and wallet spoofing', async () => {
  for (const url of ['http://127.0.0.1/secret', 'https://evil.example/image.png', 'https://user:pass@aigxuutjaqsywioxjefr.supabase.co/storage/image']) {
    const response = await callAccountTool('riftn_update_profile', { avatar_url: url }, { token: 'one', scopes: SCOPES });
    assert.equal(response.isError, true);
  }
  const response = await callAccountTool('riftn_create_post', { request_id: jobId, content: 'test', wallet: B }, { token: 'one', scopes: SCOPES });
  assert.equal(response.isError, true);
});
test('a price change cannot spend above the agreed maximum', async () => {
  let generations = 0;
  const f = fixture(() => { generations++; throw new Error('Generation must not run'); });
  const c = await connect(f);
  const response = await rpc(f, 'riftn_generate_content', { request_id: jobId, kind: 'image', model_id: 'flux-2-pro', prompt: 'A portrait', payment: 'credits', max_price_dhb: 50 }, c.access_token);
  assert.equal((await response.json()).result.isError, true);
  assert.equal(generations, 0);
});
test('expired connections are rejected and old records are collected', async () => {
  const f = fixture(), c = await connect(f);
  for (const [key, value] of f.store.data) if (key.startsWith('grant:')) value.expires = Date.now() - 1;
  assert.equal((await rpc(f, 'riftn_account', {}, c.access_token)).status, 401);
  await f.service.alarm();
  assert.equal([...f.store.data.keys()].some(key => key.startsWith('grant:')), false);
});
test('chat apps that send a client secret method or no resource can still connect', async () => {
  const f = fixture();
  const redirect = 'https://claude.ai/api/mcp/auth_callback';
  const registration = await f.service.fetch(req('/mcp/oauth/register', 'POST', { client_name: 'Chat app', redirect_uris: [redirect], token_endpoint_auth_method: 'client_secret_post' }));
  assert.equal(registration.status, 201);
  const { client_id, token_endpoint_auth_method } = await registration.json();
  assert.equal(token_endpoint_auth_method, 'none');
  const verifier = 'a'.repeat(64);
  const params = new URLSearchParams({ client_id, redirect_uri: redirect, response_type: 'code', code_challenge_method: 'S256', code_challenge: await pkce(verifier) });
  const authorize = await f.service.fetch(req('/mcp/oauth/authorize?' + params));
  assert.equal(authorize.status, 302);
  const flow = { client_id, redirect, verifier, request_id: new URL(authorize.headers.get('Location')).searchParams.get('authorization') };
  const code = new URL((await (await approve(f, flow)).json()).redirect).searchParams.get('code');
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, client_id, redirect_uri: redirect, code_verifier: verifier, resource: RESOURCE + '/' });
  const token = await f.service.fetch(req('/mcp/oauth/token', 'POST', body.toString()));
  assert.equal(token.status, 200);
});
test('a connection keeps working past the 15 minute Riftn token by rotating its own session once', async () => {
  const f = fixture();
  const c = await connect(f, { scope: 'dehub:read' });
  assert.deepEqual(f.sessions, [{ kind: 'issue', token: 'one' }]);
  const [grantKey] = [...f.store.data.keys()].filter(key => key.startsWith('grant:'));
  const grant = f.store.data.get(grantKey);
  assert.equal(grant.value.session, 'session-one-0');
  assert.ok(grant.expires - Date.now() > 29 * 24 * 3600000);
  grant.value.at = Date.now() - 20 * 60000;
  const [a, b] = await Promise.all([f.service.bearer(new Request(ORIGIN + '/mcp', { headers: { Authorization: `Bearer ${c.access_token}` } })),
    f.service.bearer(new Request(ORIGIN + '/mcp', { headers: { Authorization: `Bearer ${c.access_token}` } }))]);
  assert.equal(a.session, 'session-one-1'); assert.equal(b.session, 'session-one-1');
  assert.equal(f.sessions.filter(s => s.kind === 'refresh').length, 1);
});

test('ending or changing a connection holds while its Riftn session is being renewed', async () => {
  const f = fixture(), c = await connect(f, { scope: 'dehub:read dehub:spend', redirect: 'https://claude.ai/callback' });
  const manage = async (route, body) => (await f.service.fetch(req(`/mcp/oauth/${route}`, 'POST', body, { Origin: ORIGIN, 'x-dehub-token': 'one' }))).json();
  const [{ id }] = (await manage('connections', {})).connections;
  const bearer = () => f.service.bearer(new Request(ORIGIN + '/mcp', { headers: { Authorization: `Bearer ${c.access_token}` } }));
  // Holds the renewal open until `during` has run.
  const renew = async during => {
    let open, started;
    const gate = new Promise(resolve => { open = resolve; }), waiting = new Promise(resolve => { started = resolve; });
    f.object.fetcher = async (url, init) => { if (String(url).endsWith('/auth/refresh')) { started(); await gate; } return f.fetcher(url, init); };
    f.store.data.get(`grant:${id}`).value.at = 0;
    const call = bearer();
    call.catch(() => {});
    await waiting; await during(); open();
    return call;
  };
  await renew(() => manage('limit', { id, daily_tokens: 1000 }));
  assert.equal((await manage('connections', {})).connections[0].daily_tokens, 1000);
  await assert.rejects(renew(() => manage('disconnect', { id })), { status: 401 });
  await assert.rejects(bearer(), { status: 401 });
  assert.equal((await manage('connections', {})).connections.length, 0);
  // Both the old session and the one that arrived late are signed out.
  assert.deepEqual(f.calls.filter(call => call.url.endsWith('/auth/logout')).map(call => JSON.parse(call.init.body).refreshToken), ['session-one-1', 'session-one-2']);
});
test('a person can change what a connected app may do, and it counts at once', async () => {
  const f = fixture(), c = await connect(f, { scope: 'dehub:read dehub:social dehub:spend', redirect: 'https://claude.ai/callback' });
  const manage = (route, body, token = 'one') => f.service.fetch(req(`/mcp/oauth/${route}`, 'POST', body, { Origin: ORIGIN, 'x-dehub-token': token }));
  const list = async () => (await (await manage('connections', {})).json()).connections[0];
  const { id } = await list();
  const scopes = async () => (await f.service.bearer(new Request(ORIGIN + '/mcp', { headers: { Authorization: `Bearer ${c.access_token}` } }))).scopes;
  // Off: gone on the very next call, and the daily limit goes with it.
  assert.deepEqual((await (await manage('permissions', { id, scopes: ['dehub:read'] })).json()).scopes, ['dehub:read']);
  assert.deepEqual(await scopes(), ['dehub:read']);
  assert.equal((await list()).daily_tokens, undefined);
  const refused = await rpc(f, 'dehub_update_profile', { bio: 'New bio' }, c.access_token);
  assert.equal((await refused.json()).result?.isError ?? true, true);
  // The app may still renew by naming what it was first given. That gives nothing back.
  const renewed = await f.service.fetch(req('/mcp/oauth/token', 'POST', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.refresh_token, client_id: c.client_id, resource: RESOURCE, scope: 'dehub:read dehub:social dehub:spend' }).toString()));
  assert.equal(renewed.status, 200);
  assert.equal((await renewed.json()).scope, 'dehub:read');
  assert.deepEqual(await scopes(), ['dehub:read']);
  // On again, also something the app never asked for.
  await manage('permissions', { id, scopes: ['dehub:messages', 'dehub:read'] });
  assert.deepEqual((await scopes()).sort(), ['dehub:messages', 'dehub:read']);
  // Nothing at all, made-up permissions and other people's connections are refused.
  for (const wrong of [[], ['dehub:everything'], 'dehub:read', undefined]) assert.equal((await manage('permissions', { id, scopes: wrong })).status, 400);
  assert.equal((await manage('permissions', { id, scopes: ['dehub:read'] }, 'two')).status, 404);
  assert.deepEqual((await scopes()).sort(), ['dehub:messages', 'dehub:read']);
  await manage('disconnect', { id });
  assert.equal((await manage('permissions', { id, scopes: ['dehub:read'] })).status, 404);
});
test('ChatGPT can never be given a paying permission', async () => {
  const f = fixture(), c = await connect(f, { scope: 'dehub:read' });
  const manage = (route, body) => f.service.fetch(req(`/mcp/oauth/${route}`, 'POST', body, { Origin: ORIGIN, 'x-dehub-token': 'one' }));
  const [linked] = (await (await manage('connections', {})).json()).connections;
  assert.equal(linked.chatgpt, true);
  for (const scope of ['dehub:spend', 'dehub:ads']) assert.equal((await manage('permissions', { id: linked.id, scopes: ['dehub:read', scope] })).status, 400);
  assert.deepEqual((await f.service.bearer(new Request(ORIGIN + '/mcp', { headers: { Authorization: `Bearer ${c.access_token}` } }))).scopes, ['dehub:read']);
});
test('the connect page says when its sign-in ran out, instead of blaming the service', async () => {
  const f = fixture(), post = (body, token) => f.service.fetch(req('/mcp/oauth/connections', 'POST', body, { Origin: ORIGIN, 'x-dehub-token': token }));
  assert.equal((await post({}, 'old')).status, 401);
  assert.equal((await post('not json', 'one')).status, 400);
});

const C = '0x' + 'c'.repeat(40);
const auth = init => new Headers(init.headers).get('Authorization');
test('riftn.com and dehub.io both serve the connector, each bound to its own address', async () => {
  for (const origin of ['https://riftn.com', 'https://dehub.io']) {
    const meta = await handleAccountMcp(new Request(`${origin}/.well-known/oauth-protected-resource/mcp`), {});
    assert.equal((await meta.json()).resource, `${origin}/mcp`);
    const server = await (await handleAccountMcp(new Request(`${origin}/.well-known/oauth-authorization-server`), {})).json();
    assert.equal(server.issuer, origin);
    assert.equal(server.token_endpoint, `${origin}/mcp/oauth/token`);
  }
  assert.equal((await handleAccountMcp(new Request('https://evil.example/mcp'), {})).status, 404);
  // A dehub.io authorization cannot be exchanged as riftn.com (and the reverse).
  const f = fixture(), flow = await pending(f);
  assert.equal(new URL((await f.service.fetch(req('/mcp/oauth/authorize?' + flow.params))).headers.get('Location')).origin, 'https://riftn.com');
  const consent = await approve(f, flow);
  const code = new URL((await consent.json()).redirect).searchParams.get('code');
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, client_id: flow.client_id, redirect_uri: flow.redirect, code_verifier: flow.verifier });
  assert.equal((await f.service.fetch(new Request('https://dehub.io/mcp/oauth/token', { method: 'POST', body: body.toString() }))).status, 400);
  // Old dehub.io pages may still approve.
  const old = await pending(f);
  const legacy = await f.service.fetch(req('/mcp/oauth/approve', 'POST', { request_id: old.request_id, approve: true }, { Origin: 'https://dehub.io', 'x-dehub-token': 'one' }));
  assert.equal(legacy.status, 200);
});
test('personal keys: made on the site, shown once, work as a bearer, listed and revocable', async () => {
  const f = fixture(async (url, init) => {
    if (url.endsWith('/account_info/' + A)) return Response.json({ result: { username: 'alice', _id: 'u1' } });
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const make = (body, headers = { Origin: ORIGIN, 'x-dehub-token': 'one' }) => f.service.fetch(req('/mcp/oauth/keys', 'POST', body, headers));
  assert.equal((await make({ name: 'Bot', scopes: ['dehub:read'] }, { Origin: 'https://evil.example', 'x-dehub-token': 'one' })).status, 403);
  assert.equal((await make({ name: 'Bot', scopes: ['admin'] })).status, 400);
  const created = await make({ name: 'My bot', scopes: ['dehub:read'] });
  assert.equal(created.status, 201);
  const { key, id } = await created.json();
  assert.match(key, /^dhk_[a-f0-9]{64}$/);
  assert.ok(![...f.store.data.keys()].some(k => k.includes(key)), 'the key itself is never stored');
  const account = await (await rpc(f, 'riftn_account', {}, key)).json();
  assert.equal(account.result.structuredContent.username, 'alice');
  const write = await (await rpc(f, 'riftn_update_profile', { bio: 'x' }, key)).json();
  assert.equal(write.result.isError, true);
  const list = await (await f.service.fetch(req('/mcp/oauth/connections', 'POST', {}, { Origin: ORIGIN, 'x-dehub-token': 'one' }))).json();
  assert.equal(list.connections[0].kind, 'key');
  assert.equal(list.connections[0].hint, key.slice(-4));
  // Someone else cannot remove it; the owner can.
  await f.service.fetch(req('/mcp/oauth/disconnect', 'POST', { id }, { Origin: ORIGIN, 'x-dehub-token': 'two' }));
  assert.equal((await rpc(f, 'riftn_account', {}, key)).status, 200);
  await f.service.fetch(req('/mcp/oauth/disconnect', 'POST', { id }, { Origin: ORIGIN, 'x-dehub-token': 'one' }));
  assert.equal((await rpc(f, 'riftn_account', {}, key)).status, 401);
});
test('acting as an agent needs the agents permission and a server-issued session for an owned agent', async () => {
  const sessions = [];
  const f = fixture(async (url, init) => {
    if (url.endsWith('/my-agents/helper/session')) { sessions.push(auth(init)); return Response.json({ status: true, token: 'agent', address: C, username: 'helper' }); }
    if (url.endsWith('/my-agents/stranger/session')) return Response.json({ statusCode: 404, message: 'That is not one of your agents.' }, { status: 404 });
    if (url.endsWith('/my-agents')) return Response.json({ status: true, result: [{ address: C, username: 'helper', displayName: 'Helper' }] });
    if (url.includes('/request_follow')) return Response.json({ status: true, auth: auth(init), body: JSON.parse(init.body) });
    if (url.endsWith('/account_info/' + B)) return Response.json({ result: { isFollowing: false } });
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const social = await connect(f, { scope: 'dehub:read dehub:social' });
  const blocked = await (await rpc(f, 'riftn_follow', { target_wallet: B, action: 'follow', as_agent: 'helper' }, social.access_token)).json();
  assert.equal(blocked.result.isError, true);
  assert.match(blocked.result._meta['mcp/www_authenticate'][0], /dehub:agents/);
  assert.equal(sessions.length, 0);
  const full = await connect(f, { scope: 'dehub:read dehub:social dehub:agents' });
  const agents = await (await rpc(f, 'riftn_my_agents', {}, full.access_token)).json();
  assert.equal(agents.result.structuredContent.agents[0].username, 'helper');
  const followed = await (await rpc(f, 'riftn_follow', { target_wallet: B, action: 'follow', as_agent: '@helper' }, full.access_token)).json();
  assert.equal(followed.result.structuredContent.auth, 'Bearer agent');
  assert.deepEqual(followed.result.structuredContent.acting_as, { username: 'helper' });
  assert.deepEqual(sessions, ['Bearer one']);
  const stranger = await (await rpc(f, 'riftn_follow', { target_wallet: B, action: 'follow', as_agent: 'stranger' }, full.access_token)).json();
  assert.equal(stranger.result.isError, true);
  assert.equal(f.store.data.get(`rate:day:follow:${A}`)?.value, 1);
  // The tool input can never pick a wallet to act as.
  assert.equal((await callAccountTool('riftn_follow', { target_wallet: B, action: 'follow', as_agent: B, wallet: C }, { token: 'one', scopes: SCOPES })).isError, true);
});
test('writes stop at the daily limit, counted across the account and its agents', async () => {
  const f = fixture(async (url, init) => {
    if (url.endsWith('/my-agents/helper/session')) return Response.json({ status: true, token: 'agent', address: C, username: 'helper' });
    if (url.includes('/account_info/')) return Response.json({ result: { isFollowing: false } });
    if (url.includes('/request_follow')) return Response.json({ status: true });
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const c = await connect(f);
  const { DAILY_LIMITS } = await import('./account-mcp.js');
  const before = DAILY_LIMITS.follow;
  DAILY_LIMITS.follow = 2;
  try {
    assert.equal((await (await rpc(f, 'riftn_follow', { target_wallet: B, action: 'follow' }, c.access_token)).json()).result.isError, undefined);
    assert.equal((await (await rpc(f, 'riftn_follow', { target_wallet: B, action: 'follow', as_agent: 'helper' }, c.access_token)).json()).result.isError, undefined);
    const third = await (await rpc(f, 'riftn_follow', { target_wallet: B, action: 'follow' }, c.access_token)).json();
    assert.equal(third.result.isError, true);
    assert.match(third.result.structuredContent.error, /Daily limit/);
  } finally { DAILY_LIMITS.follow = before; }
});
test('repost checks the current state and never toggles by accident', async () => {
  let reposted = true, posts = 0;
  const f = fixture(async (url) => {
    if (url.endsWith('/nft_info/42')) return Response.json({ result: { tokenId: 42, isReposted: reposted } });
    if (url.endsWith('/repost')) { posts++; reposted = !reposted; return Response.json({ status: true, reposted, repostCount: 3 }); }
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const c = await connect(f);
  const again = await (await rpc(f, 'riftn_repost', { token_id: '42' }, c.access_token)).json();
  assert.equal(again.result.structuredContent.skipped, true);
  const undo = await (await rpc(f, 'riftn_repost', { token_id: '42', action: 'undo' }, c.access_token)).json();
  assert.equal(undo.result.structuredContent.reposted, false);
  assert.equal(posts, 1);
});

// Ads: a stand-in for the ads tables, the Token balance and the top-up.
function adsFixture({ balance = 0, tokens = '100000', topup, post } = {}) {
  const seen = [], state = { status: null, topups: [] };
  const f = fixture(async (url, init) => {
    const { pathname, search } = new URL(url), method = init.method || 'GET', headers = new Headers(init.headers);
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    if (pathname.endsWith('/wallet-session')) return Response.json({ wallet: headers.get('x-wallet-address'), token: 'signed' });
    if (pathname.endsWith('/app-tokens/me')) return Response.json({ balance: tokens });
    if (pathname.endsWith('/nft_info/42')) return Response.json({ result: post });
    if (pathname.endsWith('/app-tokens/ads/topup')) { state.topups.push(body); return topup ? topup(state.topups.length) : Response.json({ ok: true, state: 'paid' }); }
    assert.equal(headers.get('x-wallet-session'), 'signed', url);
    assert.equal(headers.get('x-dehub-token'), null, 'the account session never goes to the tables');
    if (pathname.includes('/storage/')) { seen.push(['UPLOAD', pathname]); return Response.json({ Key: 'x' }); }
    const table = pathname.split('/').at(-1);
    if (method !== 'GET') seen.push([method, table, body]);
    if (table === 'ad_accounts') return method === 'GET' ? Response.json([{ balance_usd: balance, status: 'active' }]) : new Response(null, { status: 201 });
    if (table === 'ad_creatives') return new Response(null, { status: 201 });
    if (table === 'ad_daily_stats') return Response.json([{ campaign_id: jobId, impressions: 5, clicks: 1 }, { campaign_id: jobId, impressions: 7, clicks: 0 }]);
    if (method === 'POST') { state.status = 'draft'; return Response.json([{ id: jobId, ...body }], { status: 201 }); }
    if (method === 'DELETE') { state.status = null; return new Response(null, { status: 204 }); }
    if (method === 'PATCH') { state.status = body.status; return search.includes('status=eq.') ? Response.json([{ id: jobId }]) : new Response(null, { status: 204 }); }
    return Response.json(state.status ? [{ id: jobId, name: 'Coffee', status: state.status, total_budget_usd: '70', spent_usd: '1.5', daily_budget_usd: '10' }] : []);
  });
  const call = async (name, args, grant) => (await (await rpc(f, name, args, grant.access_token)).json()).result;
  return { f, seen, state, call };
}
const claude = { redirect: 'https://claude.ai/api/mcp/auth_callback', daily_tokens: 500000 };
const ad = { request_id: jobId, daily_budget_usd: 10, days: 7, max_tokens: 70000, image_data_url: 'data:image/png;base64,iVBORw0KGgo=', link: 'https://example.com' };

test('ads need their own permission, and ChatGPT connections never get it', async () => {
  const { f, call } = adsFixture();
  const list = async token => (await (await f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, token ? { Authorization: `Bearer ${token}` } : {}))).json()).result.tools.map(t => t.name);
  const chatgpt = await connect(f);
  assert.equal(chatgpt.scope.includes('dehub:ads'), false);
  assert.equal((await list(chatgpt.access_token)).includes('riftn_create_ad'), false);
  const signedOut = await f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'User-Agent': 'openai-mcp/1.0.0' }));
  assert.equal((await signedOut.text()).includes('riftn_create_ad'), false);
  assert.equal((await call('riftn_create_ad', ad, chatgpt)).isError, true);
  const other = await connect(f, claude);
  assert.ok(other.scope.includes('dehub:ads'));
  assert.ok((await list(other.access_token)).includes('riftn_create_ad'));
});
test('listed patterns work in every regular expression engine', async () => {
  const f = fixture();
  for (const agent of ['openai-mcp/1.0.0', 'other/1.0']) {
    const { result } = await (await f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'User-Agent': agent }))).json();
    // Unicode classes, named groups and the v flag's set notation exist in JavaScript only.
    JSON.stringify(result.tools, (key, value) => { if (key === 'pattern') assert.doesNotMatch(String(value), /\\[pPku]\{|\(\?<|&&|--/); return value; });
  }
});
test('a book written from ChatGPT is free to read and never 18+', async () => {
  const f = fixture(() => Response.json({ result: { id: jobId, title: 'Tide', slug: 'tide' } })), sent = () => f.calls.filter(c => c.url.endsWith('/books'));
  const input = async agent => (await (await f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'User-Agent': agent }))).json()).result.tools.find(t => t.name === 'riftn_write_book').inputSchema.properties;
  const theirs = await input('openai-mcp/1.0.0'), others = await input('other/1.0');
  assert.deepEqual(theirs.age.enum, ['all', 'teen']);
  assert.equal(theirs.kind, undefined);
  assert.deepEqual(others.age.enum, ['all', 'teen', '18']);
  assert.ok(others.kind);
  const linked = await connect(f), write = async args => (await (await rpc(f, 'riftn_write_book', args, linked.access_token)).json()).result;
  for (const refused of [{ age: '18' }, { kind: 'book' }]) assert.match((await write({ request_id: crypto.randomUUID(), title: 'Tide', ...refused })).content[0].text, /set on https:\/\/riftn\.com/);
  assert.equal(sent().length, 0);
  assert.equal((await write({ request_id: crypto.randomUUID(), title: 'Tide', age: 'teen' })).isError, undefined);
  assert.equal(JSON.parse(sent().at(-1).init.body).mode, 'free');
});
test('ChatGPT is offered nothing that sells digital things or copies from other sites', async () => {
  const f = fixture(), ask = async (method, params = {}) => (await (await f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method, params }, { 'User-Agent': 'openai-mcp/1.0.0' }))).json()).result;
  const { tools } = await ask('tools/list'), names = tools.map(t => t.name);
  assert.ok(tools.length <= 128, `${tools.length} tools`);
  for (const name of ['riftn_memberships', 'riftn_market', 'riftn_shop', 'riftn_sell_item', 'riftn_import_post', 'riftn_prepare_payment', 'riftn_create_ad', 'riftn_set_agent_welcome']) assert.ok(!names.includes(name), name);
  // No replaced tools, and no pointers to tools that are not there.
  assert.ok(!names.includes('riftn_edit_comment'));
  const { instructions } = await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'x', version: '1' } });
  const told = `${JSON.stringify(tools)} ${instructions}`;
  assert.deepEqual([...new Set(told.match(/\briftn_[a-z_]+/g))].filter(name => !names.includes(name)), []);
  assert.doesNotMatch(told, /1,000 Tokens|price_tokens|members_only|dehub_/);
  for (const { name, description, annotations } of tools) {
    assert.ok(description, name);
    for (const hint of ['readOnlyHint', 'destructiveHint', 'openWorldHint']) assert.equal(typeof annotations[hint], 'boolean', `${name} ${hint}`);
  }
  const guide = (await ask('tools/call', { name: 'riftn_features', arguments: {} })).structuredContent;
  assert.ok(!guide.in_app.some(({ url }) => /\/(buy|launchpad|app\/wallet)$/.test(url)));
  const linked = await connect(f), priced = await (await rpc(f, 'riftn_create_post', { request_id: jobId, content: 'Hi', price_tokens: 500 }, linked.access_token)).json();
  assert.equal(priced.result.isError, true);
});
test('the tool names from before the move to Riftn keep working', async () => {
  const f = fixture(), linked = await connect(f, { redirect: 'https://claude.ai/api/mcp/auth_callback' });
  const answer = async name => (await (await rpc(f, name, {}, linked.access_token)).json()).result.structuredContent;
  assert.deepEqual(await answer('dehub_account'), await answer('riftn_account'));
});
test('an ad is saved, paid once with Tokens and sent for review', async () => {
  const { f, call, seen, state } = adsFixture();
  const grant = await connect(f, claude);
  const quote = await call('riftn_quote_ad', { daily_budget_usd: 10, days: 7 }, grant);
  assert.equal(quote.structuredContent.tokens_to_pay_now, 70000);
  assert.equal(quote.structuredContent.up_to_views, 7000);
  assert.equal(seen.length, 0);
  await Promise.all([call('riftn_create_ad', ad, grant), call('riftn_create_ad', ad, grant)]);
  const again = await call('riftn_create_ad', ad, grant);
  assert.equal(again.structuredContent.status, 'in review', JSON.stringify(again));
  assert.equal(state.topups.length, 1);
  assert.equal(state.topups[0].usd, 70);
  assert.match(state.topups[0].key, /^mcp-[0-9a-f-]{36}$/);
  assert.equal(state.status, 'pending_review');
  assert.deepEqual(seen.map(([method, table]) => [method, table]), [
    ['UPLOAD', `/storage/v1/object/store-media/${A}/ads/${jobId}.png`],
    ['POST', 'ad_accounts'], ['POST', 'ad_campaigns'], ['POST', 'ad_creatives'], ['PATCH', 'ad_campaigns'],
  ]);
  assert.equal(seen[2][2].wallet_address, A);
  assert.equal(seen[2][2].total_budget_usd, 70);
});
test('a lost payment answer is asked again with the same key', async () => {
  const { f, call, state } = adsFixture({ topup: n => { if (n === 1) throw new Error('connection lost'); return Response.json({ ok: true, state: 'paid', already: true }); } });
  const done = await call('riftn_create_ad', ad, await connect(f, claude));
  assert.equal(done.structuredContent.status, 'in review');
  assert.equal(state.topups.length, 2);
  assert.equal(new Set(state.topups.map(row => row.key)).size, 1);
});
test('an ad that cannot be paid leaves nothing behind', async () => {
  const over = adsFixture();
  assert.match((await over.call('riftn_create_ad', { ...ad, max_tokens: 50000 }, await connect(over.f, claude))).structuredContent.error, /more than the agreed/);
  const poor = adsFixture({ tokens: '1,000.5' });
  assert.match((await poor.call('riftn_create_ad', ad, await connect(poor.f, claude))).structuredContent.error, /You need 70,000 Tokens and have 1,000/);
  for (const { seen, state } of [over, poor]) { assert.equal(seen.length, 0); assert.equal(state.topups.length, 0); }
  const late = adsFixture({ topup: () => Response.json({ message: 'You need more', code: 'INSUFFICIENT' }, { status: 402 }) });
  assert.equal((await late.call('riftn_create_ad', ad, await connect(late.f, claude))).isError, true);
  assert.equal(late.state.topups.length, 1);
  assert.equal(late.state.status, null, 'the unpaid draft is removed');
});
test('the ads balance is used first, and the daily Token limit holds', async () => {
  const funded = adsFixture({ balance: 70 });
  const done = await funded.call('riftn_create_ad', { ...ad, max_tokens: 0 }, await connect(funded.f, claude));
  assert.equal(done.structuredContent.tokens_paid, 0);
  assert.equal(funded.state.topups.length, 0);
  const rich = adsFixture({ tokens: '9000000' }), grant = await connect(rich.f, claude);
  const add = (n, tokens) => rich.call('riftn_add_ads_balance', { request_id: jobId.slice(0, -1) + n, tokens }, grant);
  assert.equal((await add(2, 400000)).structuredContent.status, 'added');
  const over = await add(3, 200000);
  assert.match(over.structuredContent.error, /Nothing was paid/);
  assert.match(over.structuredContent.approve_url, /^https:\/\/riftn\.com\/connect\/chatgpt\?payment=/);
  assert.equal((await add(4, 100000)).structuredContent.status, 'added');
  assert.equal((await add(5, 5500)).isError, true, 'whole dollars only');
  assert.equal(rich.state.topups.length, 2);
});
test('only your own public post can become an ad', async () => {
  const mine = { minter: A, postType: 'feed-images', imageUrls: ['feed-images/cup.jpg'], description: 'Fresh coffee' };
  const input = { request_id: jobId, daily_budget_usd: 5, days: 3, max_tokens: 15000, post_id: '42' };
  const good = adsFixture({ post: mine });
  assert.equal((await good.call('riftn_create_ad', input, await connect(good.f, claude))).structuredContent.status, 'in review');
  const creative = good.seen.find(row => row[1] === 'ad_creatives')[2];
  assert.equal(creative.media_url, 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/feed-images/cup.jpg');
  assert.equal(creative.cta_url, `${ORIGIN}/app/post/42`);
  for (const post of [{ ...mine, minter: B }, { ...mine, isHidden: true }, { ...mine, visibility: 'followers' }, { ...mine, streamInfo: { isPayPerView: true } }, { ...mine, imageUrls: [] }]) {
    const bad = adsFixture({ post });
    assert.equal((await bad.call('riftn_create_ad', input, await connect(bad.f, claude))).isError, true);
    assert.equal(bad.seen.length + bad.state.topups.length, 0);
  }
});
test('ads can be read, paused and resumed, but not resumed without money', async () => {
  const { f, call, state } = adsFixture({ balance: 100 }), grant = await connect(f, claude);
  state.status = 'active';
  const mine = (await call('riftn_ads', {}, grant)).structuredContent;
  assert.deepEqual([mine.ads[0].views, mine.ads[0].clicks, mine.ads[0].spent_usd, mine.ads_balance_usd], [12, 1, 1.5, 100]);
  const set = action => call('riftn_set_ad_status', { ad_id: jobId, action }, grant);
  assert.equal((await set('pause')).structuredContent.status, 'paused');
  assert.equal((await set('pause')).structuredContent.changed, false);
  assert.equal((await set('resume')).structuredContent.status, 'active');
  assert.equal((await set('submit')).isError, true);
  const dry = adsFixture({ balance: 0 }), other = await connect(dry.f, claude);
  dry.state.status = 'paused';
  assert.match((await dry.call('riftn_set_ad_status', { ad_id: jobId, action: 'resume' }, other)).structuredContent.error, /Add 69,000 Tokens/);
});
test('public answers name people, never their wallets, and still work when names cannot be read', async () => {
  let down = false;
  const lookups = [], upstream = async (url, init) => {
    if (url.endsWith('/account_info/batch')) {
      lookups.push(JSON.parse(init.body).addresses);
      return down ? new Response('busy', { status: 503 }) : Response.json({ result: [{ address: A, username: 'ana', displayName: 'Ana' }, { address: B, displayName: 'Bo' }] });
    }
    const { name } = JSON.parse(init.body).params;
    const structuredContent = name === 'dehub_profile'
      ? { profile: { wallet: A, username: 'ana', avatar: `avatars/${A}.jpg`, banner: null, dhb_balance: 50 } }
      : { posts: [{ token_id: 1, author: { wallet: A, display_name: 'Ana' } }, { token_id: 2, author: { wallet: A } }, { token_id: 3, author: { wallet: B, display_name: 'Bo' } }] };
    return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [], structuredContent } });
  };
  const read = async (name, args) => (await callAccountTool(name, args, { fetch: upstream, scopes: [], token: '' })).structuredContent;
  const { posts } = await read('riftn_feed', {});
  assert.deepEqual(posts.map(p => p.author), [{ display_name: 'Ana', username: 'ana' }, { username: 'ana', display_name: 'Ana' }, { wallet: B, display_name: 'Bo' }]);
  assert.deepEqual(lookups, [[A, B]]);
  const { profile } = await read('riftn_profile', { user: 'ana' });
  assert.equal(profile.wallet, undefined);
  assert.match(profile.avatar, /^https:\/\/.+\.jpg$/);
  assert.equal(profile.tokens_held, 50);
  assert.equal(lookups.length, 1);
  down = true;
  assert.equal((await read('riftn_feed', {})).posts.length, 3);
});
test('post links, plain numbers and numbers in quotes all work, and nothing else slips through', async () => {
  const asked = [], upstream = async (url, init) => {
    const { name, arguments: args } = JSON.parse(init.body).params;
    asked.push(args);
    if (args.user === 'nobody' || args.token_id === '9') return Response.json({ jsonrpc: '2.0', id: 1, result: { isError: true, content: [], structuredContent: { error: `${name} (404): Not Found` } } });
    return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [], structuredContent: { post: { token_id: 42 } } } });
  };
  const read = (name, args) => callAccountTool(name, args, { fetch: upstream, scopes: [], token: '' });
  for (const token_id of ['42', 42, 'https://riftn.com/post/42', 'https://riftn.com/app/post/42?ref=ana', 'https://dehub.io/app?short=42'])
    assert.equal((await read('riftn_post', { token_id })).structuredContent.post.token_id, 42, String(token_id));
  assert.deepEqual(new Set(asked.map(a => a.token_id)), new Set(['42']));
  asked.length = 0;
  for (const token_id of ['https://riftn.com.evil.example/post/42', 'https://evil.example/post/42', 'https://riftn.com/post/42abc', '-42', 4.2, true, null, ['42']])
    assert.equal((await read('riftn_post', { token_id })).isError, true, String(token_id));
  assert.equal(asked.length, 0);
  await read('riftn_comments', { token_id: 42, limit: '5' });
  assert.deepEqual(asked.at(-1), { token_id: '42', limit: 5, page: 0 });
  assert.equal((await read('riftn_comments', { token_id: '42', limit: '500' })).isError, true);
  for (const user of ['ana', '@ana', 'https://riftn.com/ana']) { await read('riftn_profile', { user }); assert.equal(asked.at(-1).user, 'ana'); }
  assert.equal((await read('riftn_profile', { user: '@nobody' })).structuredContent.error, 'No Riftn account called nobody.');
  assert.match((await read('riftn_post', { token_id: '9' })).structuredContent.error, /^No post with that number/);
});
test('answers say Tokens, and leave what people wrote alone', async () => {
  const { tidy } = await import('./account-mcp-shape.js');
  assert.deepEqual(tidy({ priceDhb: 5, dhb_total: 2, currency: 'DHB', text: 'I like DHB', rows: [{ amountDHB: 1 }] }),
    { priceTokens: 5, tokens_total: 2, currency: 'Tokens', text: 'I like DHB', rows: [{ amountTokens: 1 }] });
});
test('codes only go to web pages, the person\'s own computer or known desktop apps', () => {
  for (const good of ['https://claude.ai/api/mcp/auth_callback', 'http://localhost:4312/callback', 'http://127.0.0.1/cb', 'cursor://anysphere.cursor-mcp/oauth/callback', 'vscode://vscode.github-authentication/did-authenticate'])
    assert.equal(validRedirect(good), true, good);
  for (const bad of ['http://example.com/cb', 'http://localhost.evil.example/cb', 'javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'myapp://cb', 'https://ana:pw@example.com/cb', 'https://example.com/cb#x', 'https://example.com:8443/cb', 5, null])
    assert.equal(validRedirect(bad), false, String(bad));
  assert.equal(redirectAllowed(['http://localhost:1/callback'], 'http://localhost:9999/callback'), true);
  for (const other of ['http://localhost:9999/other', 'http://127.0.0.1:9999/callback', 'http://localhost:9999/callback?next=x', 'https://localhost/callback'])
    assert.equal(redirectAllowed(['http://localhost:1/callback'], other), false, other);
  assert.equal(redirectAllowed(['cursor://app/cb'], 'cursor://other/cb'), false);
});
test('an app can describe itself at its own web address, and only for itself', async () => {
  const page = 'https://app.example/client.json', callback = 'https://app.example/callback';
  for (const bad of ['http://app.example/client.json', 'https://app.example/', 'https://127.0.0.1/client.json', 'https://localhost/client.json', 'https://db.internal/client.json', 'https://riftn.com/client.json', 'https://app.example:8443/client.json', 'https://app.example/client.json?x=1'])
    assert.equal(isClientDocument(bad), false, bad);
  const ask = async (document, redirect = callback) => {
    const f = fixture(url => { assert.equal(url, page); return typeof document === 'string' ? new Response(null, { status: 302, headers: { Location: document } }) : Response.json(document); });
    const params = new URLSearchParams({ client_id: page, redirect_uri: redirect, resource: RESOURCE, response_type: 'code', code_challenge_method: 'S256', code_challenge: await pkce('a'.repeat(64)), scope: SCOPES.join(' ') });
    return { f, response: await f.service.fetch(req('/mcp/oauth/authorize?' + params)) };
  };
  const real = { client_id: page, client_name: 'Example', redirect_uris: [callback] };
  assert.equal((await ask({ ...real, client_id: 'https://other.example/client.json' })).response.status, 400);
  assert.equal((await ask({ ...real, redirect_uris: ['http://example.com/cb'] })).response.status, 400);
  assert.equal((await ask('https://127.0.0.1/secret')).response.status, 400);
  assert.equal((await ask(real, 'https://evil.example/callback')).response.status, 400);
  const { f, response } = await ask(real);
  assert.equal(response.status, 302);
  const flow = { client_id: page, redirect: callback, verifier: 'a'.repeat(64), request_id: new URL(response.headers.get('Location')).searchParams.get('authorization') };
  // An approval that names no permissions leaves messages, paying and ads off for an app we don't know.
  const target = new URL((await (await approve(f, flow, 'one', true, {})).json()).redirect);
  assert.equal(target.searchParams.get('iss'), ORIGIN);
  const { scope } = await (await exchange(f, flow, target.searchParams.get('code'))).json();
  assert.match(scope, /dehub:read/);
  assert.doesNotMatch(scope, /messages|spend|ads/);
});
test('a permission that is switched off is never given, and none can be added', async () => {
  const f = fixture(), flow = await pending(f, { scope: 'dehub:read dehub:social', redirect: 'https://claude.ai/api/mcp/auth_callback' });
  const { redirect } = await (await approve(f, flow, 'one', true, { scopes: ['dehub:read', 'dehub:spend'] })).json();
  const { scope } = await (await exchange(f, flow, new URL(redirect).searchParams.get('code'))).json();
  assert.equal(scope, 'dehub:read');
  const empty = await pending(f, { scope: 'dehub:read', redirect: 'https://claude.ai/api/mcp/auth_callback' });
  assert.equal((await approve(f, empty, 'one', true, { scopes: [] })).status, 400);
});
