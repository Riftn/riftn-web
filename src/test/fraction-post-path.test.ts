import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { fractionOfferPath, fractionPostPath } from '../lib/fraction-post-path';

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

it('recovers the exact offer from an internal link and rejects conflicting targets', () => {
  const deepLink = '/app/post/42/info?tab=ownership&from=fraction-offer&offerId=original&buy=1';
  const expected = '/app/post/42/info?tab=ownership&from=fraction-offer&offerId=original';
  expect(fractionOfferPath(undefined, { metadata: { deepLink } })).toBe(expected);
  expect(fractionOfferPath(42, { deepLink })).toBe(expected);
  expect(fractionOfferPath(43, { deepLink })).toBeNull();
  expect(fractionOfferPath(42, { deepLink, offerId: 'other' })).toBeNull();
  expect(fractionOfferPath(42, { deepLink: deepLink + '&offerId=other' })).toBeNull();
  expect(fractionOfferPath(42, { deepLink: '/app/post/42/info?offerId=bad%26buy' })).toBeNull();
  expect(fractionOfferPath(undefined, { deepLink: 'https://example.com/app/post/42' })).toBeNull();
  expect(fractionOfferPath(undefined, { deepLink: '/app/post/0' })).toBeNull();
});

it('opens Ownership for the referenced post without starting a trade', () => {
  expect(fractionOfferPath(42, { metadata: { offer_id: 'original' } })).toBe('/app/post/42/info?tab=ownership&from=fraction-offer&offerId=original');
  for (const id of [42, '42']) {
    expect(fractionOfferPath(id)).toBe('/app/post/42/info?tab=ownership&from=fraction-offer');
  }
  for (const id of [null, undefined, 0, '0', -1, 1.5, '42?buy=1', '../42', {}, Number.MAX_SAFE_INTEGER + 1]) {
    expect(fractionOfferPath(id)).toBeNull();
  }
});

it('routes background offers to the same post without forwarding purchase instructions', async () => {
  const handlers = new Map();
  const targets: string[] = [];
  const self = {
    addEventListener: handlers.set.bind(handlers),
    clients: { matchAll: async () => [] },
    registration: { showNotification: (_: string, options: { data: { url: string } }) => targets.push(options.data.url) },
  };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, URLSearchParams });
  for (const payload of [
    { type: 'fraction_offer', url: '/app/post/42/info?tab=ownership&from=fraction-offer&offerId=original&buy=1' },
    { type: 'fraction_offer', tokenId: 43, url: '/app/post/42' },
    { type: 'fraction_offer', tokenId: 42, metadata: { offerId: 'original' } },
    { type: 'fraction_offer', url: '/app/post/42?buy=1' },
    { type: 'fraction_offer', url: 'https://example.com/post/42' },
    { type: 'fraction_offer_accepted', url: '/app/post/42' },
  ]) {
    await new Promise<void>(resolve => handlers.get('push')({ data: { json: () => payload }, waitUntil: resolve }));
  }
  expect(targets).toEqual([
    fractionOfferPath(42, { offerId: 'original' }),
    '/app/notifications',
    '/app/post/42/info?tab=ownership&from=fraction-offer&offerId=original',
    fractionOfferPath(42),
    '/app/notifications',
    '/app/post/42',
  ]);
});
