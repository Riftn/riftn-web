import { expect, it } from 'vitest';
import { startupFailover } from './startup-failover';

it('tries all live alternatives immediately, then backs off between attempts', () => {
  const retry = (n: number) => startupFailover(true, false, 3, n);
  expect(retry(1)).toEqual({ next: 1, delay: 0 });
  expect(retry(2)).toEqual({ next: 2, delay: 0 });
  expect(retry(3)).toEqual({ next: 0, delay: 1000 });
  expect(retry(4)).toEqual({ next: 1, delay: 1000 });
  expect(retry(6)).toEqual({ next: 0, delay: 2000 });
  expect(retry(30)).toEqual({ next: 0, delay: 10000 });
});

it('leaves recordings, single sources and mid-playback recovery alone', () => {
  expect(startupFailover(false, false, 2, 1)).toBeNull();
  expect(startupFailover(true, false, 1, 1)).toBeNull();
  expect(startupFailover(true, true, 2, 1)).toBeNull();
});
