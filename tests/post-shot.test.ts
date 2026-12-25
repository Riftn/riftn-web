import assert from 'node:assert/strict';
import { afterEach, test } from 'vitest';
import { handlePostShot, shotText } from '../server/post-shot.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const user = { username: 'ana', displayName: 'Ana', avatarImageUrl: 'statics/avatars/a.jpg', badgeBalance: 20000 };
const post = (over = {}) => ({
  tokenId: 10, postType: 'feed-simple', name: ' ', description: 'Line one\r\n\r\nLine two [soundtrack:1:a:b:c]',
  minterUser: user, mintername: 'ana', minterDisplayName: 'Ana', imageUrls: [], plansDetails: [], streamInfo: {}, ...over,
});
const comment = (id, over = {}) => ({ id: String(id), tokenId: 10, content: `Comment ${id}`, parentId: null, user, ...over });

async function ask({ record = post(), records = {}, comments = [], commentId = '' } = {}) {
  globalThis.fetch = async (url) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('/comments')) {
      const items = comments.filter((item) => [searchParams.get('commentId')].includes(item.id));
      return Response.json({ result: { items } });
    }
    return new Response('', { status: 404 });
  };
  const response = await handlePostShot(new Request('https://riftn.com/_shot/10.json'), '10', commentId, async (id) => id === '10' ? record : records[id] ?? null, {});
  return { status: response.status, body: await response.json() };
}

test('keeps the words as written', () => {
  assert.equal(shotText('a  b\r\n\r\n<Riftn.com> &amp; c'), 'a  b\n\n<Riftn.com> & c');
});

test('sends a public post with its line breaks and no song tag', async () => {
  const { status, body } = await ask();
  assert.equal(status, 200);
  assert.equal(body.post.text, 'Line one\n\nLine two');
  assert.equal(body.post.avatar, 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/avatars/a.jpg');
  assert.equal(body.post.badge, '/brand/share-badges/crab.png');
});

for (const [name, over] of Object.entries({
  'pay-per-view': { streamInfo: { isPayPerView: true } },
  'token-gated': { streamInfo: { isLockContent: true } },
  'subscriber-only': { plansDetails: [{ id: 1 }] },
  'followers-only': { visibility: 'followers' },
  hidden: { isHidden: true },
  'age-rated': { contentRating: 'mature' },
  'a private account': { minterUser: { ...user, isPrivate: true } },
})) {
  test(`refuses ${name} posts, and comments on them`, async () => {
    const record = post(over);
    assert.deepEqual(await ask({ record }), { status: 403, body: { error: 'restricted' } });
    assert.equal((await ask({ record, comments: [comment(5)], commentId: '5' })).status, 403);
  });
}

test('a quoted post that is closed to strangers sends nothing of itself', async () => {
  const record = post({ isQuotePost: true, quotedTokenId: 11, quotedPost: post({ tokenId: 11, description: 'secret' }) });
  const { body } = await ask({ record, records: { 11: post({ tokenId: 11, description: 'secret', streamInfo: { isPayPerView: true } }) } });
  assert.deepEqual(body.post.quote, { gone: true });
  assert.ok(!JSON.stringify(body).includes('secret'));
});

test('a reply comes after the comment it answers', async () => {
  const { body } = await ask({ comments: [comment(5), comment(6, { parentId: 5 })], commentId: '6' });
  assert.deepEqual(body.comments.map((item) => item.text), ['Comment 5', 'Comment 6']);
});

test('a hidden comment is never sent, and a reply stands without it', async () => {
  const comments = [comment(5, { hiddenByCreator: true }), comment(6, { parentId: 5 })];
  assert.equal((await ask({ comments, commentId: '5' })).status, 404);
  assert.deepEqual((await ask({ comments, commentId: '6' })).body.comments.map((item) => item.text), ['Comment 6']);
});

test('every photo is sent, in order', async () => {
  const { body } = await ask({ record: post({ postType: 'feed-images', imageUrls: ['nfts/images/10-1.jpg', 'nfts/images/10-2.jpg'] }) });
  assert.deepEqual(body.post.media.map((item) => item.url.split('/').pop()), ['10-1.jpg', '10-2.jpg']);
});
