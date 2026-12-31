import test from 'node:test';
import assert from 'node:assert/strict';
import { callAccountTool, SCOPES } from './account-mcp.js';
import { readResource } from './account-mcp-guide.js';
import { forEveryone } from './account-mcp-mature.js';
import { A, B } from './account-mcp-fixture.mjs';

const post = (tokenId, more) => ({ tokenId, minter: B, createdAt: '2026-12-27T00:00:00Z', name: `Post ${tokenId}`, ...more });
const adult = post(2, { contentRating: 'mature' });
const feed = [post(1), adult, post(3, { contentRating: 'safe' }), post(4, { quotedPost: adult }), post(5, { category: ['general', 'adult'] }), post(6, { contentRating: 'blocked' }), post(7, { name: 'New NSFW set' })];
const service = seen => async url => {
  const { pathname } = new URL(url);
  seen?.push(pathname);
  if (pathname.endsWith('/nft_info/2')) return Response.json({ result: adult });
  if (pathname.endsWith('/nft_info/1')) return Response.json({ result: feed[0] });
  if (pathname.endsWith('/account_info/batch')) return Response.json({ result: [] });
  if (pathname.endsWith('/functions/v1/dehub-mcp')) return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [], structuredContent: { post: { token_id: 1, title: 'Post 1' }, users: [{ username: 'ana', bio: 'Painter, 18 years in' }, { username: 'x', bio: 'Adult-oriented content. 18+ only.' }] } } });
  return Response.json({ result: feed });
};
const ctx = (chatgpt, seen) => ({ fetch: service(seen), token: 'one', wallet: A, scopes: SCOPES, chatgpt });
const ids = ({ structuredContent }) => structuredContent.result.map(p => p.token_id);

test('ChatGPT gets nothing marked 18+, and is told how much was left out', async () => {
  const everyone = await callAccountTool('riftn_my_feed', {}, ctx(true));
  assert.deepEqual(ids(everyone), ['1', '3']);
  assert.match(everyone.structuredContent.left_out, /^5 not for all ages/);
  const other = await callAccountTool('riftn_my_feed', {}, ctx(false));
  assert.deepEqual(ids(other), ['1', '2', '3', '4', '5', '6', '7']);
  assert.equal(other.structuredContent.left_out, undefined);
});
test('ChatGPT cannot open an 18+ post or its comments by number', async () => {
  for (const name of ['riftn_post', 'riftn_comments', 'riftn_read_post_as_me']) {
    const seen = [], refusal = await callAccountTool(name, { token_id: '2' }, ctx(true, seen));
    assert.equal(refusal.isError, true, name);
    assert.match(refusal.structuredContent.error, /not for all ages.*https:\/\/riftn\.com/);
    assert.ok(!seen.some(path => path.endsWith('/dehub-mcp')), name);
    assert.notEqual((await callAccountTool(name, { token_id: '1' }, ctx(true))).isError, true, name);
    assert.notEqual((await callAccountTool(name, { token_id: '2' }, ctx(false))).isError, true, name);
  }
  assert.deepEqual((await callAccountTool('riftn_search', { query: 'ana' }, ctx(true))).structuredContent.users.map(u => u.username), ['ana']);
  assert.equal((await readResource('riftn://post/2', ctx(true))).error, 'Resource not found.');
  assert.ok((await readResource('riftn://post/1', ctx(true))).contents);
});
test('own things keep working: a new post still being checked, the own profile, a private chat', () => {
  const mine = { address: A, username: 'me', aboutMe: '18+ only' }, them = { address: B, username: 'x', aboutMe: '18+ only' };
  assert.equal(forEveryone(A)({ result: [post(8, { minter: A, contentRating: 'pending' }), post(9, { contentRating: 'pending' })] }).result.length, 1);
  assert.deepEqual(forEveryone(A)({ result: mine }), { result: mine });
  assert.throws(() => forEveryone(A)({ result: them }), /not for all ages/);
  assert.deepEqual(forEveryone(A)([{ _id: 'dm', participants: [{ participant: them }], lastMessage: 'hi' }]), [{ _id: 'dm', participants: [{ participant: { address: B, username: 'x' } }], lastMessage: 'hi' }]);
  assert.deepEqual(forEveryone(A)({ items: [{ id: 'm', isMature: true }, { id: 'b', ageRating: '18' }, { id: 't', ageRating: 'teen' }] }).items.map(x => x.id), ['t']);
});
