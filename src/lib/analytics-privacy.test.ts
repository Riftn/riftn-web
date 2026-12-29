import { expect, it } from 'vitest';
import { scrubAnalyticsProperties } from './analytics-privacy';

it('removes callback credentials and private path segments from page and person data', () => {
  const input = {
    $current_url: 'https://riftn.com/auth/confirm?token_hash=secret#access_token=secret',
    $pathname: '/overlay/secret',
    $set_once: { $initial_referrer: 'https://riftn.com/communities/join/secret', $initial_search: '?code=secret' },
    pages: ['/r/secret', '/video/42?code=secret'],
    count: 2,
  };
  const result = scrubAnalyticsProperties(input);
  expect(JSON.stringify(result)).not.toContain('secret');
  expect(result.$current_url).toBe('https://riftn.com/auth/confirm');
  expect(result.pages).toEqual(['/r/[redacted]', '/video/42']);
  expect(result.count).toBe(2);
  expect(input.$pathname).toBe('/overlay/secret');
});
