import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Miniflare, WorkerResponse, convertV4MiniflareOptions, productionWorkerModules } from './worker-bundle.mjs';

const ME = `0x${'a'.repeat(40)}`, API = 'https://api.dehub.io/api', CDN = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com', SUPABASE = 'https://aigxuutjaqsywioxjefr.supabase.co';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(20).fill(1)]);
const answer = (value, init) => new WorkerResponse(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' }, ...init });
let redirectQuote = false, posted, stored;
const outbound = [];
const routes = {
  [`${SUPABASE}/functions/v1/ai-quote`]: async request => {
    assert.deepEqual(await request.json(), { kind: 'image', modelId: 'flux-2-pro' });
    if (redirectQuote) return new WorkerResponse(null, { status: 302, headers: { Location: 'https://untrusted.example/quote' } });
    return answer({ priceDhb: 36, priceUsd: 0.036 });
  },
  [`${API}/auth/verify`]: () => answer({ address: ME }),
  [`${API}/auth/connector-session`]: () => answer({ status: true, token: 'session', refreshToken: 'again' }),
  [`${API}/account_info/${ME}`]: () => answer({ result: { address: ME, username: 'me' } }),
  [`${CDN}/video.mp4`]: () => new WorkerResponse(new Uint8Array(3_000_000).fill(7), { headers: { 'Content-Type': 'video/mp4', 'Content-Length': '3000000' } }),
  [`${CDN}/cover.png`]: () => new WorkerResponse(PNG, { headers: { 'Content-Type': 'image/png' } }),
  [`${API}/user_mint`]: async request => { const form = await request.formData(); posted = { text: form.get('description'), files: form.getAll('file').map(file => file.size), length: request.headers.get('Content-Length') }; return answer({ result: { createdTokenId: 5 } }); },
  [`${SUPABASE}/functions/v1/wallet-session`]: () => answer({ wallet: ME, token: 'signed' }),
};
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: await productionWorkerModules(), compatibilityDate: '2026-07-18',
  durableObjects: { ACCOUNT_MCP: { className: 'AccountMcpAuth', useSQLite: true } },
  outboundService: async request => {
    outbound.push(request.url);
    if (request.url.startsWith(`${SUPABASE}/storage/v1/object/store-media/`)) { stored = { type: request.headers.get('Content-Type'), size: (await request.arrayBuffer()).byteLength }; return answer({ Key: 'x' }); }
    assert.ok(routes[request.url], `Unexpected request to ${request.url}`);
    return routes[request.url](request);
  },
}));
const send = (path, body, headers = {}, method = 'POST') => mf.dispatchFetch(`https://riftn.com${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}), redirect: 'manual' });
const rpc = async (method, params, token) => {
  const response = await send('/mcp', { jsonrpc: '2.0', id: 1, method, params }, token ? { Authorization: `Bearer ${token}` } : {});
  return { status: response.status, headers: response.headers, result: (await response.json()).result };
};
try {
  const { result: initialized } = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'runtime-check', version: '1' } });
  assert.equal(initialized.serverInfo.version, '4.0.0');
  const { result: { tools } } = await rpc('tools/list', {});
  const schema = tools.find(tool => tool.name === 'dehub_quote_generation').inputSchema;
  assert.equal(schema.type, 'object');
  assert.ok(schema.properties.kind.enum.includes('image'));
  assert.deepEqual(schema.required.sort(), ['kind', 'model_id']);
  const input = { name: 'dehub_quote_generation', arguments: { kind: 'image', model_id: 'flux-2-pro' } };
  const { result: quote } = await rpc('tools/call', input);
  assert.notEqual(quote.isError, true, JSON.stringify(quote));
  assert.equal(quote.structuredContent.price_tokens, 36);
  redirectQuote = true;
  assert.equal((await rpc('tools/call', input)).result.isError, true);
  assert.equal(outbound.length, 2, 'A quote redirect must never be followed');
  const signedOut = await rpc('tools/call', { name: 'dehub_account', arguments: {} });
  assert.equal(signedOut.status, 401);
  assert.match(signedOut.headers.get('WWW-Authenticate'), /resource_metadata=/);

  // Sign in the way an app does, then send a real video through.
  const redirect = 'https://claude.ai/api/mcp/auth_callback', verifier = 'v'.repeat(64);
  const { client_id } = await (await send('/mcp/oauth/register', { client_name: 'Check', redirect_uris: [redirect], token_endpoint_auth_method: 'none' })).json();
  const start = await send(`/mcp/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id, redirect_uri: redirect, scope: 'dehub:read dehub:social', state: 's', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', resource: 'https://riftn.com/mcp' })}`, undefined, {}, 'GET');
  const request_id = new URL(start.headers.get('Location')).searchParams.get('authorization');
  const allowed = await (await send('/mcp/oauth/approve', { request_id, approve: true }, { Origin: 'https://riftn.com', 'x-dehub-token': 'session' })).json();
  const code = new URL(allowed.redirect).searchParams.get('code');
  const { access_token } = await (await mf.dispatchFetch('https://riftn.com/mcp/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', client_id, code, redirect_uri: redirect, code_verifier: verifier, resource: 'https://riftn.com/mcp' }) })).json();
  assert.equal((await rpc('tools/call', { name: 'dehub_account', arguments: {} }, access_token)).result.structuredContent.username, 'me');
  const { result: made } = await rpc('tools/call', { name: 'dehub_create_post', arguments: { request_id: '9dbdd100-45bc-4a9c-a8c2-9ea19a930001', content: 'Hi', media_type: 'video', media_url: `${CDN}/video.mp4`, thumbnail_url: `${CDN}/cover.png` } }, access_token);
  assert.notEqual(made.isError, true, JSON.stringify(made));
  assert.deepEqual(posted.files, [3_000_000, PNG.length]);
  const { result: link } = await rpc('tools/call', { name: 'dehub_upload_link', arguments: {} }, access_token);
  const upload = await mf.dispatchFetch(link.structuredContent.upload_url, { method: 'PUT', body: PNG });
  assert.equal(upload.status, 200, await upload.text());
  assert.deepEqual(stored, { type: 'image/png', size: PNG.length });
  console.log('Production Worker MCP: quotes never follow redirects, signed-out calls ask to sign in, and videos and uploads pass through whole.');
} finally { await mf.dispose(); }
