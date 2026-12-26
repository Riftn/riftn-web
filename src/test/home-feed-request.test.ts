import { expect, it } from 'vitest';
import { isHomeFeedRequest } from '../../tests/home-feed-request.mjs';
import { POST_CARDS } from '../build/feed-code-groups';
import { hashOf } from '../build/steady-names';

const request = (file: string) => ({ url: () => 'https://riftn.com/assets/' + file });

it('records the first PostFeed request even when it precedes dismissal', () => {
  expect(POST_CARDS.test('/src/components/app/feeds/HomeFeed.tsx')).toBe(true);
  const feed = request(`PostFeed-${hashOf('feed')}.js`);
  const parts = request('PostParts.vx0oQ-feMiCa0u.js');
  const first = (covered: typeof feed[], dismiss: typeof feed[]) =>
    [...covered.map(req => ['covered', req] as const), ...dismiss.map(req => ['dismiss', req] as const)]
      .find(([, req]) => isHomeFeedRequest(req))?.[0];

  expect(first([parts], [feed])).toBe('dismiss');
  expect(first([feed], [feed])).toBe('covered');
  expect(first([parts], [])).toBeUndefined();
});

it('requires the exact production feed script and eight URL-safe hash characters', () => {
  expect(isHomeFeedRequest(request('PostFeed-C_6R-Aci.js'))).toBe(true);
  for (const file of ['PostFeed-C_6R-Aci.css', 'PostFeed-C_6R-Aci.js.map', 'PostFeed-short.js',
    'PostFeed-extra-C_6R-Aci.js', 'HomePage-C_6R-Aci.js', 'PostFeed-C_6R-Aci.js?other']) {
    expect(isHomeFeedRequest(request(file))).toBe(false);
  }
  expect(isHomeFeedRequest({ url: () => 'https://example.org/assets/PostFeed-C_6R-Aci.js' })).toBe(false);
});
