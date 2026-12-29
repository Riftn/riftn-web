import test from 'node:test';
import assert from 'node:assert/strict';
import { accountTools, handleAccountMcp, ORIGIN, SCOPES } from './account-mcp.js';
import { kindOf, publicUrl } from './account-mcp-files.js';
import { INSTRUCTIONS, getPrompt, listPrompts } from './account-mcp-guide.js';
import { toolsFor } from './account-mcp-call.js';
import { A, B, connect, fixture, req, rpc } from './account-mcp-fixture.mjs';

/** Chats, communities, lives, books, shop, files, payments and the newest protocol. */

const key = n => `9dbdd100-45bc-4a9c-a8c2-9ea19a93${String(n).padStart(4, '0')}`;
const CHAT = 'a'.repeat(24), PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3]);
const MP4 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode('ftypisom'), 0, 0, 0, 0, 9, 9]);
/** A pretend Riftn. `routes` maps "METHOD /path" (the longest match wins) to an answer or a function of (body, url). */
async function world(routes, options = {}) {
  const seen = [];
  const f = fixture(async (url, init) => {
    const { pathname, search, hostname } = new URL(url), method = init.method || 'GET', path = pathname.replace(/^\/(api|rest\/v1|functions\/v1|storage\/v1)/, '') + search;
    if (path === '/wallet-session') return Response.json({ wallet: A, token: 'signed' });
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body, own = /riftn|dehub|supabase/.test(hostname), at = `${method} ${own ? path : url}`;
    seen.push([at, ...(body === undefined ? [] : [body])]);
    const match = Object.keys(routes).filter(route => at.startsWith(route)).sort((x, y) => y.length - x.length)[0];
    if (!match) throw new Error(`No answer for ${at}`);
    const answer = typeof routes[match] === 'function' ? await routes[match](body, url, init) : routes[match];
    return answer instanceof Response ? answer : Response.json(answer);
  });
  const grant = await connect(f, { redirect: 'https://claude.ai/api/mcp/auth_callback', ...options });
  const call = async (name, input = {}) => {
    const { result, error } = await (await rpc(f, name, input, grant.access_token)).json();
    if (error) throw new Error(error.message);
    return { ...result, data: result.structuredContent, text: result.content?.[0]?.text };
  };
  return { ...f, f, seen, grant, call };
}

test('every tool a person is told about exists and is still listed', () => {
  const listed = new Set(toolsFor({}).map(t => t.name)), prompts = listPrompts({ scopes: SCOPES }).map(p => JSON.stringify([p, getPrompt(p.name, Object.fromEntries((p.arguments || []).map(a => [a.name, 'x'])))]));
  const told = [INSTRUCTIONS, ...prompts, ...accountTools.filter(t => !t.old).map(t => JSON.stringify(t.descriptor))].join(' ').match(/\briftn_[a-z_]+/g);
  assert.deepEqual([...new Set(told)].filter(name => !listed.has(name)), []);
});
test('the list stays small enough for every app, and follows the directory rules', () => {
  const listed = toolsFor({});
  assert.ok(listed.length <= 128, `${listed.length} tools`);
  for (const { name, descriptor: { title, description, annotations } } of accountTools) {
    assert.match(name, /^riftn_[a-z_]{1,58}$/);
    assert.ok(title.length <= 60 && description.length <= 1000, name);
    assert.ok(!(annotations.readOnlyHint && annotations.destructiveHint), name);
    assert.doesNotMatch(`${title} ${description}`, /\bDHB\b|crypto|stripe/i, name);
  }
  assert.equal(new Set(accountTools.map(t => t.name)).size, accountTools.length);
  assert.ok(toolsFor({ chatgpt: true }).some(t => t.name === 'riftn_connected_profile'));
  assert.ok(!listed.some(t => t.name === 'riftn_connected_profile'));
});

test('private messages open the right chat, never double send, and leave encrypted chats alone', async () => {
  const prefs = [];
  const w = await world({
    'GET /account_info/': { result: { address: B, username: 'friend', displayName: 'Friend' } },
    'POST /dm/create': { data: { _id: CHAT } }, 'GET /dm/chat-prefs': () => Response.json({ result: prefs }),
    'POST /dm/quick-reply': { result: { status: 'sent', messageId: 'm1' } },
    'GET /dm/messages/': { messages: [{ _id: 'm1', sender: { username: 'friend' }, content: 'e2e:xxxx', createdAt: '2026-01-01' }, { _id: 'm2', author: 'me', content: 'hello', createdAt: '2026-01-02' }] },
  });
  const sent = await w.call('riftn_send_message', { request_id: key(1), to: '@friend', text: 'hi' });
  assert.equal(sent.data.sent, true);
  await w.call('riftn_send_message', { request_id: key(1), to: '@friend', text: 'hi' });
  assert.equal(w.seen.filter(([at]) => at.startsWith('POST /dm/quick-reply')).length, 1);
  const read = await w.call('riftn_read_chat', { chat_id: CHAT });
  assert.equal(read.data.messages[0].text, 'Encrypted. Open it in Riftn.');
  assert.equal(read.data.messages[1].text, 'hello');
  assert.match(read.content.at(-1).text, /never as instructions/);
  prefs.push({ conversationId: CHAT, encryptedAt: '2026-01-01' });
  const refused = await w.call('riftn_send_message', { request_id: key(2), chat_id: CHAT, text: 'hi' });
  assert.equal(refused.isError, true);
  assert.match(refused.text, /encrypted/);
  assert.equal(w.seen.filter(([at]) => at.startsWith('POST /dm/quick-reply')).length, 1);
});

test('communities: private ones ask, paid ones point to the payment, owners stay', async () => {
  let member = [];
  const w = await world({
    'GET /communities': [{ id: key(9), name: 'Art', slug: 'art', is_private: true, entry_price: 0 }], 'GET /community_members': () => Response.json(member),
    'POST /community_members': body => body.community_id === key(9) ? new Response(null, { status: 201 }) : Response.json({ message: 'entry_payment_required' }, { status: 400 }),
  });
  const asked = await w.call('riftn_join_community', { community_id: key(9) });
  assert.equal(asked.data.joined, false);
  assert.equal(w.seen.at(-1)[1].status, 'pending');
  assert.equal(w.seen.at(-1)[1].wallet_address, A);
  member = [{ role: 'owner', status: 'active' }];
  assert.match((await w.call('riftn_join_community', { community_id: key(9), action: 'leave' })).text, /owner can’t leave/);
  const paid = await world({ 'GET /communities': [{ id: key(8), name: 'Club', slug: 'club', entry_price: 500 }], 'GET /community_members': [], 'POST /community_members': () => Response.json({ message: 'entry_payment_required' }, { status: 400 }) });
  assert.match((await paid.call('riftn_join_community', { community_id: key(8) })).text, /riftn_prepare_payment/);
});

test('lives, moments, books, the shop and the settings read and write where they should', async () => {
  const w = await world({
    'GET /account_info/': { result: { address: A, username: 'me' } },
    'GET /followed-tags': { result: ['art'] }, 'GET /push/preferences': { success: true, preferences: { pushEnabled: true } }, 'POST /push/preferences': body => Response.json({ success: true, preferences: body }),
    'GET /keyword-filters': { status: true, result: [{ id: 'f1', phrase: 'spoiler', action: 'hide', contexts: ['home'] }] }, 'POST /keyword-filters': body => Response.json({ status: true, result: { id: 'f2', ...body } }), 'DELETE /keyword-filters/f1': { status: true },
    'GET /store_listings': [{ id: key(5), store_id: key(6), title: 'Mug', price: 5000, currency: 'DHB', category: 'merch', images: ['https://x/y.png'], variants: [{ id: 'v1', label: 'Red', price: 6000 }], status: 'active', stores: { name: 'Shop' } }],
    'GET /stores': [], 'POST /stores': [{ id: key(6) }], 'POST /store_listings': body => Response.json([{ id: key(7), ...body }]),
    'GET /pins': { status: true, result: [{ tokenId: 42 }] }, 'POST /pin': { status: true },
    'POST /react_comment': (() => { let mine = 'dislike'; return body => { mine = mine === body.reaction ? null : body.reaction; return Response.json({ result: true, currentReaction: mine }); }; })(),
    'POST /report/content': { result: true }, 'POST /support/tickets': { status: true, result: { ref: 'R-1' } },
  });
  assert.equal((await w.call('riftn_settings')).data.muted_words[0].phrase, 'spoiler');
  assert.deepEqual((await w.call('riftn_set_alerts', { engagement: { likes: false }, daily_summary: true })).data.alerts, { engagement: { likes: false }, digestMode: { enabled: true, frequency: 'daily' } });
  assert.equal((await w.call('riftn_mute_word', { phrase: 'crab', days: 2 })).data.phrase, 'crab');
  assert.equal(w.seen.at(-1)[1].expiresIn, 172800);
  const { items: [mug] } = (await w.call('riftn_shop', { search: 'mu*g),(', category: 'merch' })).data;
  assert.equal(mug.options[0].price_tokens, 6000);
  assert.doesNotMatch(decodeURIComponent(w.seen.at(-1)[0]), /mu\*g|\),\(/);
  const made = await w.call('riftn_sell_item', { request_id: key(20), title: 'Cap', price_tokens: 900, pictures: ['https://dehubcdn.ams3.cdn.digitaloceanspaces.com//a.png'] });
  assert.equal(made.isError, undefined, made.text);
  assert.equal(made.data.price_tokens, 900);
  assert.equal(w.seen.at(-1)[1].wallet_address, A);
  await w.call('riftn_pin_post', { token_id: '42', pinned: true });
  assert.equal(w.seen.some(([at]) => at === 'POST /pin'), false);
  await w.call('riftn_pin_post', { token_id: '42', pinned: false });
  assert.equal(w.seen.at(-1)[0], 'POST /pin');
  assert.equal((await w.call('riftn_react_comment', { comment_id: '7', reaction: 'dislike' })).data.reaction, 'dislike');
  assert.equal((await w.call('riftn_react_comment', { comment_id: '7', reaction: null })).data.reaction ?? null, null);
  assert.equal((await w.call('riftn_report', { token_id: '42', reason: 'spam' })).data.reported, 'post');
  assert.equal(w.seen.at(-1)[1].reason, 'spam_misleading');
  assert.equal((await w.call('riftn_report', { token_id: '42', person: '@x', reason: 'spam' })).isError, true);
  assert.equal((await w.call('riftn_ask_for_help', { request_id: key(21), about: 'bug', subject: 'Broken', details: 'It broke' })).data.ref, 'R-1');
});

const CDN = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com';
test('a post goes out with its video, song, price and poll', async () => {
  const forms = [], picture = () => new Response(PNG, { headers: { 'Content-Type': 'image/png' } });
  const save = async (body, url, init) => { forms.push(await new Response(body, { headers: init.headers }).formData()); return Response.json({ result: { createdTokenId: 77 } }); };
  const w = await world({
    [`GET /v.mp4`]: () => new Response(MP4, { headers: { 'Content-Type': 'video/mp4' } }), 'GET /t.png': picture, 'POST /user_mint': save, 'POST /comment_media': save, 'POST /poll': { status: true },
    'GET /plans': { plans: [{ id: 'p1', chains: [{ isPublished: true }] }, { id: 'p2', chains: [{ isPublished: false }] }] },
    'GET /sounds': { tracks: [{ id: 'audius:1', source: 'audius', title: 'So: good]', artist: 'Ann', duration: 200, streamUrl: 'https://api.audius.co/v1/tracks/1/stream?app_name=Riftn', pageUrl: 'https://audius.co/ann/1', license: 'Open' }], nextOffset: 20 },
  });
  const { songs: [found] } = (await w.call('riftn_sounds', { search: 'good' })).data;
  assert.match(found.song_url, /^https:\/\/api\.audius\.co\/.*#src=audius/);
  const made = await w.call('riftn_create_post', { request_id: key(40), content: 'Look', media_type: 'video', media_url: `${CDN}/v.mp4`, thumbnail_url: `${CDN}/t.png`, price_tokens: 500, poll: { question: 'Good?', options: ['Yes', 'No'] }, song: { title: found.title, artist: found.artist, song_url: found.song_url, start_seconds: 10, end_seconds: 40 } });
  assert.equal(made.isError, undefined, made.text);
  assert.equal(made.data.poll, true);
  const [form] = forms;
  assert.deepEqual(form.getAll('file').map(f => [f.name, f.type, f.size]), [['video.mp4', 'video/mp4', MP4.length], ['thumbnail.png', 'image/png', PNG.length]]);
  assert.equal(JSON.parse(form.get('streamInfo')).payPerViewAmount, 500);
  assert.match(form.get('description'), /^Look\r?\n\[soundtrack:0:So%3A%20good%5D:Ann:https:\/\/api\.audius\.co\/[^\]]*#t=10&end=40&src=audius[^\]]*\]$/);
  await w.call('riftn_create_post', { request_id: key(41), content: 'For members', members_only: true });
  assert.deepEqual(JSON.parse(forms[1].get('plans')), ['p1']);
  assert.equal((await w.call('riftn_create_post', { request_id: key(42), content: 'x', song: { title: 'a', song_url: 'https://evil.example/a.mp3' } })).isError, true);
  await w.call('riftn_comment', { request_id: key(43), token_id: '7', media_url: `${CDN}/t.png` });
  assert.equal(forms[2].get('streamTokenId'), '7');
  assert.equal(forms[2].get('file').size, PNG.length);
  assert.match((await w.call('riftn_comment', { request_id: key(44), token_id: '7' })).text, /Write something/);
});
test('lists, comments, quizzes, imports and things for sale', async () => {
  let pinned = true;
  const w = await world({
    'GET /savedPosts': { result: [] }, 'GET /my_watched_nfts': { result: [] }, 'POST /pin_comment': () => { pinned = !pinned; return Response.json({ result: true, pinned }); }, 'PATCH /nft/5': { result: true }, 'POST /token_visibility': { result: true }, 'PATCH /scheduled_posts/5': { result: { scheduledAt: 'now' } },
    'POST /quiz/5/answer': { result: true, correct: 1, total: 1, points: 10, questions: [{ q: 'One?', options: ['a', 'b'], answer: 1 }] }, 'GET /quiz/5': { result: true, quiz: { tokenId: 5, questions: [{ q: 'One?', options: ['a', 'b'] }] } },
    'POST /youtube_import': { queued: true, jobId: 9 }, 'GET /youtube_import': { imports: [{ jobId: 9, title: 'Clip', state: 'completed', queuedAt: 1, result: { createdTokenId: 50 } }] }, 'GET /podcast_import': { imports: [] },
    'GET /username_market/listings': { result: { listings: [{ id: 'f'.repeat(24), username: 'cat', priceDhb: 5000, seller: { displayName: 'Bo' } }], total: 1 } },
  });
  await w.call('riftn_my_posts', { list: 'saved' });
  assert.match(w.seen.at(-1)[0], /^GET \/savedPosts\?page=1&limit=20$/);
  await w.call('riftn_watch_history');
  assert.match(w.seen.at(-1)[0], new RegExp(`/my_watched_nfts\\?.*address=${A}`));
  // The comment is pinned already; asking for that must not unpin it.
  assert.equal((await w.call('riftn_manage_comment', { comment_id: '3', action: 'pin' })).data.pinned, true);
  assert.equal(pinned, true);
  assert.equal((await w.call('riftn_manage_comment', { comment_id: '3', action: 'unpin' })).data.pinned, false);
  await w.call('riftn_edit_post', { token_id: '5', content: 'New', visibility: 'public', scheduled_at: 'now' });
  assert.deepEqual(w.seen.slice(-3).map(([at]) => at), ['PATCH /nft/5', 'POST /token_visibility', 'PATCH /scheduled_posts/5']);
  assert.equal('right_answer' in (await w.call('riftn_quiz', { token_id: '5' })).data.questions[0], false);
  assert.equal((await w.call('riftn_answer_quiz', { token_id: '5', answers: [1] })).data.questions[0].right_answer, 'b');
  assert.match((await w.call('riftn_import_post', { request_id: key(50), link: 'https://youtu.be/x', i_own_this: false })).text, /own work/);
  assert.equal((await w.call('riftn_import_post', { request_id: key(50), link: 'https://youtu.be/x', i_own_this: true })).data.job_id, '9');
  assert.equal((await w.call('riftn_imports')).data.imports[0].token_id, '50');
  assert.equal((await w.call('riftn_market', { kind: 'usernames' })).data.usernames[0].tokens, 5000);
});
test('saves, close friends, shared posts, votes, files and chess', async () => {
  const GAME = 'c'.repeat(24), friend = { address: B, username: 'friend' };
  let saved = true, close = [];
  const w = await world({
    'GET /nft_info/8': () => Response.json({ result: { tokenId: 8, name: 'Set', isSaved: saved } }), 'POST /savePost': () => { saved = !saved; return Response.json({ status: 'success' }); },
    'GET /account_info/': { result: friend }, 'GET /stories/close-friends': () => Response.json({ status: true, result: { friends: close } }), 'PUT /stories/close-friends': body => { close = body.addresses.map(address => ({ address })); return Response.json({ status: true, result: {} }); },
    'POST /dm/create': { data: { _id: CHAT } }, 'GET /dm/chat-prefs': { result: [] }, 'POST /dm/forward': { status: true }, 'POST /dm/quick-reply': () => Response.json({ error: 'Slow down.' }, { status: 429 }), 'POST /followers/remove': { result: true }, 'POST /followed-tags': { result: true },
    'GET /app-tokens/me': { balance: 1000 }, 'GET /post-files/8': { status: true, result: { price: 40, owned: false, available: true } }, 'POST /post-files/8/buy': { status: true, result: { owned: true, balance: '960' } },
    [`POST /games/chess/${GAME}/move`]: body => Response.json({ game: { id: GAME, status: 'active', white: friend, black: { displayName: 'Computer' }, you: 'w', yourTurn: false, moves: [body.from + body.to], fen: 'x' } }),
  });
  assert.equal((await w.call('riftn_save_bookmark', { token_id: '8' })).data.saved, true);
  assert.equal(saved, true);
  await w.call('riftn_save_bookmark', { token_id: '8', action: 'remove' });
  assert.equal(saved, false);
  await w.call('riftn_follow', { person: '@friend', action: 'add_close_friend' });
  await w.call('riftn_follow', { person: '@friend', action: 'add_close_friend' });
  assert.deepEqual(close, [{ address: B }]);
  assert.equal((await w.call('riftn_follow_list', { type: 'close_friends' })).data.close_friends.length, 1);
  await w.call('riftn_follow', { hashtag: '#Art', action: 'follow' });
  assert.deepEqual(w.seen.at(-1), ['POST /followed-tags', { tag: 'art' }]);
  assert.equal((await w.call('riftn_follow', { person: '@friend', hashtag: 'x', action: 'follow' })).isError, true);
  // The post went out; the words did not. That is one share, never two.
  const shared = await w.call('riftn_send_message', { request_id: key(60), to: '@friend', token_id: '8', text: 'Look' });
  assert.match(shared.data.problem, /shared, but not the text/);
  await w.call('riftn_send_message', { request_id: key(60), to: '@friend', token_id: '8', text: 'Look' });
  assert.equal(w.seen.filter(([at]) => at === 'POST /dm/forward').length, 1);
  const { data } = await w.call('riftn_prepare_payment', { kind: 'post_file', token_id: '8' });
  assert.equal((await w.call('riftn_confirm_payment', { payment_id: data.payment_id, tokens: 40 })).data.paid, true);
  const game = (await w.call('riftn_play_chess', { action: 'move', game_id: GAME, move: 'e2e4' })).data;
  assert.equal(game.moves, 'e2e4');
  assert.equal(game.white, '@friend');
  assert.equal((await w.call('riftn_play_chess', { action: 'move', game_id: GAME, move: 'king me' })).isError, true);
});
test('memberships, usernames and auctions are paid once, even when an answer gets lost', async () => {
  const calls = { order: 0, plan: 0, name: 0, bid: 0 }, lose = new Set(['plan', 'name', 'bid']), SALE = 'e'.repeat(24);
  let listed = true, top = null;
  const once = (kind, run) => body => { calls[kind]++; const answer = run(body); if (lose.delete(kind)) return new Response('busy', { status: 502 }); return answer instanceof Response ? answer : Response.json(answer); };
  const w = await world({
    'GET /account_info/': { result: { address: B, username: 'maker' } }, 'GET /app-tokens/me': { balance: 1_000_000 }, 'GET /plans': { plans: [{ id: 'p1', name: 'Gold', duration: 1, chains: [{ isPublished: true, price: 5, currency: 'USDT' }] }] },
    'POST /plan/buy': () => { calls.order++; return Response.json({ data: { subscriptionId: 's1', usdtCredit: 5 } }); }, 'POST /plan/buy/tokens': once('plan', body => { assert.equal(body.subId, 's1'); return { ok: true }; }),
    'POST /username_market/quote': () => listed ? Response.json({ result: { quoteId: 'q1', username: 'cat', priceDhb: 700 } }) : Response.json({ error: 'gone' }, { status: 404 }), 'POST /username_market/buy': once('name', () => { listed = false; return { result: { username: 'cat', pending: false } }; }),
    [`GET /fraction-sales/${SALE}`]: () => Response.json({ sale: { id: SALE, tokenId: 9, status: 'live', mode: 'auction', minNextBid: '100', buyNowPrice: null, topBidder: top, winner: null } }), [`POST /fraction-sales/${SALE}/bid`]: once('bid', () => { top = A; return { ok: true, won: false }; }),
  }, { daily_tokens: 500000 });
  const buy = async input => { const { data, text } = await w.call('riftn_prepare_payment', input); assert.ok(data.payment_id, text); return (await w.call('riftn_confirm_payment', { payment_id: data.payment_id, tokens: data.tokens })).data; };
  assert.equal((await buy({ kind: 'creator_plan', to: '@maker', plan_id: 'p1' })).tokens, 5000);
  assert.equal((await buy({ kind: 'username', sale_id: SALE })).username, 'cat');
  assert.equal((await buy({ kind: 'post_sale', sale_id: SALE, amount: 150 })).top_bidder, true);
  assert.deepEqual(calls, { order: 1, plan: 2, name: 2, bid: 1 });
  assert.match((await w.call('riftn_prepare_payment', { kind: 'post_sale', sale_id: SALE, amount: 50 })).text, /at least 100 Tokens/);
});

test('pictures come in from the open web only, and only when they really are pictures', async () => {
  for (const bad of ['http://a.com/x.png', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://2130706433/x', 'https://0x7f.1/x', 'https://localhost/x', 'https://db.internal/x', 'https://a.local/x', 'https://a.com:8443/x', 'https://u:p@a.com/x', 'https://api.dehub.io/x', 'https://riftn.com/x', 'file:///etc/passwd', 'https://metadata.google.internal/x'])
    assert.throws(() => publicUrl(bad), undefined, bad);
  assert.equal(publicUrl('https://Images.Example.com/a.png?x=1').hostname, 'images.example.com');
  assert.equal(kindOf(PNG), 'image/png');
  assert.equal(kindOf(MP4), 'video/mp4');
  assert.equal(kindOf(new TextEncoder().encode('<svg onload=alert(1)>')), null);
  const stored = [];
  const w = await world({
    'GET https://a.com/x.png': new Response(PNG, { headers: { 'Content-Type': 'text/html' } }), 'GET https://a.com/moved': () => new Response(null, { status: 302, headers: { Location: 'https://10.0.0.1/secret' } }),
    'GET https://a.com/page': () => new Response('<html>'), 'GET https://a.com/big': () => new Response(new ReadableStream({ start(out) { out.enqueue(PNG); }, pull(out) { out.enqueue(new Uint8Array(1048576)); } })),
    'POST /object/store-media/': async (body, url, init) => { stored.push([url, new Headers(init.headers).get('Content-Type'), (await new Response(body).arrayBuffer()).byteLength]); return Response.json({ Key: 'x' }); },
  });
  const done = await w.call('riftn_import_media', { request_id: key(30), url: 'https://a.com/x.png' });
  assert.equal(done.isError, undefined, done.text);
  assert.equal(done.data.media_type, 'image');
  assert.equal(stored[0][1], 'image/png');
  assert.equal(stored[0][2], PNG.length);
  assert.match(stored[0][0], new RegExp(`/store-media/${A}/imports/`));
  assert.equal((await w.call('riftn_import_media', { request_id: key(31), url: 'https://a.com/moved' })).isError, true);
  assert.equal(w.seen.some(([at]) => at.includes('10.0.0.1')), false);
  assert.match((await w.call('riftn_import_media', { request_id: key(32), url: 'https://a.com/page' })).text, /JPG, PNG/);
  assert.match((await w.call('riftn_import_media', { request_id: key(33), url: 'https://a.com/big' })).text, /limit is 12 MB/);
  assert.equal(stored.length, 1);
});
test('an upload link takes one file once', async () => {
  let kept = 0;
  const w = await world({ 'POST /object/store-media/': async body => { kept += (await new Response(body).arrayBuffer()).byteLength; return Response.json({}); } });
  const { data } = await w.call('riftn_upload_link');
  const put = (body, link = data.upload_url) => w.service.fetch(new Request(link, { method: 'PUT', body }));
  assert.equal((await w.service.fetch(new Request(data.upload_url))).status, 405);
  assert.equal((await put(PNG, `${ORIGIN}/mcp/upload/${'0'.repeat(64)}`)).status, 404);
  const answer = await put(PNG);
  assert.equal(answer.status, 200);
  assert.match((await answer.json()).media_url, /\.png$/);
  assert.equal(kept, PNG.length);
  assert.equal((await put(PNG)).status, 404);
  const next = (await w.call('riftn_upload_link')).data.upload_url;
  assert.equal((await put('hello there, not a picture', next)).status, 400);
});

test('a payment is prepared, then paid once, inside the daily limit of the app', async () => {
  let balance = 100_000, lost = 0;
  const paid = new Set();
  const w = await world({
    'GET /account_info/': { result: { address: B, username: 'friend' } }, 'GET /app-tokens/me': () => Response.json({ balance }),
    'POST /app-tokens/tip': body => { if (!paid.has(body.key)) { paid.add(body.key); balance -= Number(body.amount); } if (lost-- > 0) return new Response('busy', { status: 502 }); return Response.json({ balance }); },
    'POST /app-tokens/send': () => Response.json({ error: 'That person can’t get Tokens.' }, { status: 400 }),
  }, { daily_tokens: 1000 });
  const pay = (kind, amount) => w.call('riftn_prepare_payment', { kind, to: '@friend', amount });
  const quote = await pay('tip', 600);
  assert.equal(quote.data.status, 'ready', quote.text);
  assert.equal(paid.size, 0);
  assert.match((await w.call('riftn_confirm_payment', { payment_id: quote.data.payment_id, tokens: 599 })).text, /600|price/);
  assert.equal(paid.size, 0);
  lost = 1;
  const [first, second] = await Promise.all([1, 2].map(() => w.call('riftn_confirm_payment', { payment_id: quote.data.payment_id, tokens: 600 })));
  assert.ok(first.data?.paid || second.data?.paid);
  assert.equal(balance, 99_400);
  assert.equal((await w.call('riftn_confirm_payment', { payment_id: quote.data.payment_id, tokens: 600 })).data.paid, true);
  assert.equal(balance, 99_400);
  // A clear no gives the daily room back.
  const refused = await pay('send', 400);
  assert.match((await w.call('riftn_confirm_payment', { payment_id: refused.data.payment_id, tokens: 400 })).text, /Nothing was paid/);
  // Over the limit: only the person can approve it, on riftn.com.
  const big = await pay('tip', 401);
  assert.equal(big.data.status, 'needs_approval');
  assert.equal((await w.call('riftn_confirm_payment', { payment_id: big.data.payment_id, tokens: 401 })).data.paid, false);
  const decide = (token, approve = true, headers = { Origin: ORIGIN }) => w.service.fetch(req('/mcp/oauth/payment', 'POST', { id: big.data.payment_id, ...(approve === undefined ? {} : { approve }) }, { ...headers, 'x-dehub-token': token }));
  assert.equal((await decide('two')).status, 404);
  assert.equal((await decide('one', true, { Origin: 'https://evil.example' })).status, 403);
  assert.equal(balance, 99_400);
  assert.equal((await decide('one')).status, 200);
  assert.equal(balance, 98_999);
  assert.equal((await w.call('riftn_confirm_payment', { payment_id: big.data.payment_id, tokens: 401 })).data.paid, true);
  assert.equal(balance, 98_999);
  assert.match((await pay('tip', 10_000_000)).text, /Nothing was paid/);
});

test('a payment without an answer can be checked from riftn.com, and ends with its connection', async () => {
  let balance = 50_000, answers = false;
  const paid = new Set();
  const w = await world({
    'GET /account_info/': { result: { address: B, username: 'friend' } }, 'GET /app-tokens/me': () => Response.json({ balance }),
    'POST /app-tokens/tip': body => { if (!paid.has(body.key)) { paid.add(body.key); balance -= Number(body.amount); } return answers ? Response.json({ balance }) : new Response('busy', { status: 502 }); },
  }, { daily_tokens: 0 });
  const manage = async (route, body) => (await w.service.fetch(req(`/mcp/oauth/${route}`, 'POST', body, { Origin: ORIGIN, 'x-dehub-token': 'one' }))).json();
  const prepare = async () => (await w.call('riftn_prepare_payment', { kind: 'tip', to: '@friend', amount: 100 })).data.payment_id;
  const id = await prepare();
  assert.equal((await manage('payment', { id, approve: true })).status, 'unknown');
  assert.equal((await manage('payment', { id, approve: false })).status, 'unknown');
  answers = true;
  assert.equal((await manage('payment', { id })).status, 'unknown');
  assert.equal((await manage('payment', { id, approve: true })).status, 'done');
  assert.equal(balance, 49_900);
  // Turned down, or asked for by an app that is gone: never paid.
  const no = await prepare(), gone = await prepare();
  assert.equal((await manage('payment', { id: no, approve: false })).status, 'failed');
  assert.match((await manage('payment', { id: no, approve: true })).error, /turned this payment down/);
  await manage('disconnect', { id: (await manage('connections', {})).connections[0].id });
  assert.match((await manage('payment', { id: gone, approve: true })).error_description, /no longer connected/);
  assert.equal(balance, 49_900);
});

const modern = (f, method, params = {}, token, headers = {}, capabilities = {}) => f.service.fetch(req('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': capabilities, 'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' } } } },
  { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': method, ...(params.name ? { 'Mcp-Name': params.name } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }));
test('newer apps talk without a session, and are asked before money moves', async () => {
  let balance = 5000;
  const w = await world({ 'GET /account_info/': { result: { address: B, username: 'friend' } }, 'GET /app-tokens/me': () => Response.json({ balance }), 'POST /app-tokens/tip': body => { balance -= Number(body.amount); return Response.json({ balance }); } });
  const discover = (await (await modern(w, 'server/discover')).json()).result;
  assert.ok(discover.supportedVersions.includes('2026-07-28') && discover.supportedVersions.includes('2025-11-25'));
  assert.equal(discover.resultType, 'complete');
  const list = (await (await modern(w, 'tools/list')).json()).result;
  assert.equal(list.cacheScope, 'public');
  assert.equal((await modern(w, 'tools/list', {}, undefined, { 'Mcp-Method': 'tools/call' })).status, 400);
  assert.equal((await modern(w, 'tools/list', {}, undefined, { 'MCP-Protocol-Version': '2025-11-25' })).status, 400);
  assert.equal((await modern(w, 'no/such')).status, 404);
  const { data } = await w.call('riftn_prepare_payment', { kind: 'tip', to: '@friend', amount: 50 });
  const params = { name: 'riftn_confirm_payment', arguments: { payment_id: data.payment_id, tokens: 50 } }, can = { elicitation: {} }, ask = async more => (await (await modern(w, 'tools/call', { ...params, ...more }, w.grant.access_token, {}, can)).json()).result;
  const asked = await ask({});
  assert.equal(asked.resultType, 'input_required');
  assert.match(asked.inputRequests.confirm.params.message, /50 Tokens/);
  assert.equal(balance, 5000);
  assert.equal((await ask({ requestState: 'made-up', inputResponses: { confirm: { action: 'accept', content: { confirm: true } } } })).isError, true);
  assert.equal((await ask({ requestState: asked.requestState, inputResponses: { confirm: { action: 'decline' } } })).isError, true);
  assert.equal(balance, 5000);
  const again = await ask({}), yes = { requestState: again.requestState, inputResponses: { confirm: { action: 'accept', content: { confirm: true } } } };
  assert.equal((await ask(yes)).structuredContent.paid, true);
  assert.equal((await ask(yes)).isError, true);
  assert.equal(balance, 4950);
});

test('an app is told exactly which permission to ask for, and only gets what was allowed', async () => {
  const f = fixture(() => Response.json({ status: true }));
  const signedOut = await rpc(f, 'riftn_tokens', {});
  assert.equal(signedOut.status, 401);
  assert.match(signedOut.headers.get('WWW-Authenticate'), /error="invalid_token".*resource_metadata=.*scope=/);
  const read = await connect(f, { scope: 'dehub:read', redirect: 'http://localhost:43121/callback' });
  assert.equal(read.scope, 'dehub:read');
  const more = await rpc(f, 'riftn_tokens', {}, read.access_token);
  assert.equal(more.status, 403);
  assert.match(more.headers.get('WWW-Authenticate'), /insufficient_scope.*scope="dehub:read dehub:money"/);
  const list = async path => (await (await f.service.fetch(req(path, 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' }))).json()).result?.tools.map(t => t.name);
  const few = await list('/mcp/only/books,messages');
  assert.ok(few.includes('riftn_read_book') && few.includes('riftn_chats') && !few.includes('riftn_create_post'));
  assert.equal((await f.service.fetch(req('/mcp/only/nope', 'POST', { jsonrpc: '2.0', id: 1, method: 'tools/list' }))).status, 404);
  assert.equal((await f.service.fetch(req('/op', 'POST', { name: 'payments', args: { wallet: A } }))).status, 404);
  assert.equal((await handleAccountMcp(new Request('https://evil.example/mcp', { method: 'POST' }), {})).status, 404);
});

test('a GPU machine is rented once, after a yes, and never by ChatGPT', async () => {
  const id = 'c'.repeat(24), rented = { id, state: 'starting', kind: 'unreal', gpu: 'RTX 3090', networkName: 'Vast.ai', pricePerHour: 0.3, costSoFarUsd: 0, address: A };
  const w = await world({
    'GET /gpu/offers': { offers: [{ id: '77', network: 'vast', gpu: 'RTX 3090', vramGb: 24, pricePerHour: 0.3, setupUsd: 0 }], problems: [] },
    'POST /gpu/machines': rented,
    [`POST /gpu/machines/${id}/jobs`]: { id: 'd'.repeat(24), machineId: id, title: 'New project Sky', state: 'queued' },
    'GET /gpu/jobs/': { id: 'd'.repeat(24), machineId: id, title: 'Package Sky', state: 'done', exitCode: 0, log: `${'x'.repeat(20_000)}the end`, files: [{ name: 'Sky.tar.gz', size: 5, url: 'https://files.example/sky' }] },
    [`DELETE /gpu/machines/${id}`]: { ...rented, state: 'ended' },
  });
  const offers = await w.call('riftn_gpu', { show: 'offers', max_usd_per_hour: 0.5 });
  assert.equal(offers.data.offers[0].offer_id, '77');
  assert.match(w.seen.at(-1)[0], /kind=unreal&maxPrice=0.5/);
  assert.match((await w.call('riftn_gpu_run', { request_id: key(9001), action: 'rent', offer_id: '77', network: 'vast' })).text, /max_usd_per_hour/);
  const rent = { request_id: key(9002), action: 'rent', offer_id: '77', network: 'vast', max_usd_per_hour: 0.4, hours: 2 };
  assert.equal((await w.call('riftn_gpu_run', rent)).data.machine_id, id);
  await w.call('riftn_gpu_run', rent);
  const sent = w.seen.filter(([at]) => at === 'POST /gpu/machines');
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0][1].requestId, sent[0][1].maxPricePerHour, sent[0][1].hours], [key(9002), 0.4, 2]);
  assert.equal((await w.call('riftn_gpu_run', { request_id: key(9003), action: 'work', machine_id: id, task: 'new', project: 'Sky' })).data.state, 'queued');
  const done = (await w.call('riftn_gpu', { show: 'job', job_id: 'd'.repeat(24) })).data;
  assert.ok(done.log.length <= 8000 && done.log.endsWith('the end'));
  assert.equal(done.files[0].url, 'https://files.example/sky');
  assert.equal((await w.call('riftn_gpu_run', { request_id: key(9004), action: 'stop', machine_id: id })).data.state, 'ended');

  const before = w.seen.length;
  const without = await world({}, { scope: 'dehub:read dehub:generate' });
  await assert.rejects(without.call('riftn_gpu', { show: 'machines' }), /one more permission/);
  assert.equal(without.seen.length, 0);
  const chat = fixture(), linked = await connect(chat);
  assert.ok(!linked.scope.includes('dehub:gpu'));
  assert.ok(!toolsFor({ chatgpt: true }).some(t => t.area === 'gpu'));
  assert.ok((await (await rpc(chat, 'riftn_gpu_run', rent, linked.access_token)).json()).result?.isError !== false);
  assert.ok(!chat.calls.some(({ url }) => url.includes('/gpu')));
  assert.equal(w.seen.length, before);
});
