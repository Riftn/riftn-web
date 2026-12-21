import { afterEach, expect, it, vi } from 'vitest';
import { preloadHomeRoute } from './preload-home-route';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('evaluates a hinted sidebar in its own turn and lets the layout handle failed warmups', async () => {
  const calls: string[] = [];
  vi.stubGlobal('scheduler', { yield: async () => { calls.push('yield'); } });
  const sidebar = async () => { calls.push('sidebar'); throw new Error('warmup'); };
  await preloadHomeRoute(async () => calls.push('layout'), async () => calls.push('feed'), true, sidebar);
  expect(calls).toEqual(['sidebar', 'yield', 'layout', 'yield', 'feed']);
});

it('gives the hinted phone navigation its own turn without waiting on unhinted routes', async () => {
  const calls: string[] = [];
  vi.stubGlobal('scheduler', { yield: async () => { calls.push('yield'); } });
  const phone = async () => calls.push('bar');
  const layout = async () => calls.push('layout');
  const home = async () => calls.push('home');
  await preloadHomeRoute(layout, home, true, undefined, phone);
  expect(calls).toEqual(['yield', 'bar', 'yield', 'layout', 'yield', 'home']);
  calls.length = 0;
  await preloadHomeRoute(layout, home, false, undefined, phone);
  expect(calls).toEqual(['layout', 'home']);
});

it('only waits for the bottom bar on narrow screens', async () => {
  const { loadAppLayout, MobileBottomNav } = await import('./bottom-nav-code');
  const bar = vi.spyOn(MobileBottomNav, 'preload').mockResolvedValue({ default: vi.fn() });
  const layout = vi.fn(async () => 'ready');
  expect(await loadAppLayout(layout, false)).toBe('ready');
  expect(bar).not.toHaveBeenCalled();
  expect(await loadAppLayout(layout, true)).toBe('ready');
  expect(bar).toHaveBeenCalledOnce();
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
