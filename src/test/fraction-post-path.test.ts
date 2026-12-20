import { expect, it } from 'vitest';
import { fractionPostPath } from '../lib/fraction-post-path';

const post = { tokenId: 42 };

it('links public and legacy fraction posts to the normal post viewer', () => {
  expect(fractionPostPath(post, '42', false)).toBe('/app/post/42');
  expect(fractionPostPath({ ...post, visibility: 'public' }, '42', false)).toBe('/app/post/42');
});

it('does not infer audience access from holding a fraction', () => {
  for (const restriction of [{ isHidden: true }, { justMe: true }, { visibility: 'followers' }, { visibility: 'direct' }] as const) {
    expect(fractionPostPath({ ...post, ...restriction }, '42', false)).toBeNull();
    expect(fractionPostPath({ ...post, ...restriction }, '42', true)).toBe('/app/post/42');
  }
});

it('omits unavailable posts, standalone NFTs and mismatched routes even for owners', () => {
  for (const restriction of [{ isDeleted: true }, { nftOnly: true }, { contentRating: 'blocked' }, { contentRating: 'pending' }] as const) {
    expect(fractionPostPath({ ...post, ...restriction }, '42', true)).toBeNull();
  }
  expect(fractionPostPath(post, undefined, true)).toBeNull();
  expect(fractionPostPath(post, '43', true)).toBeNull();
});
