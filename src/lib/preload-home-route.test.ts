import { afterEach, expect, it, vi } from 'vitest';
import { preloadHomeRoute } from './preload-home-route';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('yields between evaluating preloaded modules and waits for the feed', async () => {
  const calls: string[] = [];
  vi.stubGlobal('scheduler', { yield: async () => { calls.push('yield'); } });
  let finish!: () => void;
  const feed = new Promise<void>(resolve => { finish = resolve; });
  const ready = preloadHomeRoute(async () => calls.push('layout'), () => {
    calls.push('feed');
    return feed;
  }, true).then(() => calls.push('ready'));
  await vi.waitFor(() => expect(calls).toEqual(['layout', 'yield', 'feed']));
  finish();
  await ready;
  expect(calls[calls.length - 1]).toBe('ready');
});

it('uses a separate task when the scheduler is unavailable', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('scheduler', undefined);
  const home = vi.fn(async () => {});
  const ready = preloadHomeRoute(async () => {}, home, true);
  await Promise.resolve();
  expect(home).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  await ready;
  expect(home).toHaveBeenCalledOnce();
});

it('starts both downloads immediately without HTML hints and propagates failures', async () => {
  const layout = vi.fn(async () => { throw new Error('layout failed'); });
  const home = vi.fn(async () => {});
  const ready = preloadHomeRoute(layout, home, false);
  expect(layout).toHaveBeenCalledOnce();
  expect(home).toHaveBeenCalledOnce();
  await expect(ready).rejects.toThrow('layout failed');
});
