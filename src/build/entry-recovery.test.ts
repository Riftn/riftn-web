import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ENTRY_RECOVERY } from './entry-recovery';

const reload = vi.fn();
const lost = (message = 'Failed to fetch dynamically imported module: https://riftn.com/assets/index-a.js') =>
  new Function('location', 'url', 'err', `${ENTRY_RECOVERY}entryLost(url,err)`)({ reload }, '/assets/index-a.js', new Error(message));
const answer = (status: number, type = 'text/javascript') => new Response(null, { status, headers: { 'content-type': type } });

beforeEach(() => { vi.useFakeTimers(); sessionStorage.clear(); reload.mockClear(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('waits for the start file to answer, then reloads once', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(answer(404)).mockResolvedValueOnce(answer(200, 'text/html')).mockResolvedValue(answer(200));
  vi.stubGlobal('fetch', fetch);
  lost();
  await vi.advanceTimersByTimeAsync(2600);
  expect(reload).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('reloads a page whose file is gone for good, and stops after six tries', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => answer(404)));
  for (let i = 0; i < 8; i++) { lost(); await vi.advanceTimersByTimeAsync(45_000); }
  expect(reload).toHaveBeenCalledTimes(6);
});

it('only waits while there is no connection', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
  lost();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reload).not.toHaveBeenCalled();
});

it('leaves an error inside the app alone', async () => {
  const fetch = vi.fn(async () => answer(200));
  vi.stubGlobal('fetch', fetch);
  lost('x is not a function');
  await vi.advanceTimersByTimeAsync(20_000);
  expect(fetch).not.toHaveBeenCalled();
});
