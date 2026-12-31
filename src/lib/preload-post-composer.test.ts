import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const loaded = vi.hoisted(() => ({ times: 0 }));
vi.mock('@/features/post/PostModal', () => { loaded.times++; return { PostModal: () => null }; });

beforeEach(() => { vi.resetModules(); loaded.times = 0; vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] }); });
afterEach(() => { vi.useRealTimers(); });

it('answers the finger before it starts fetching the composer', async () => {
  const { warmPostComposer } = await import('./preload-post-composer');
  warmPostComposer();
  warmPostComposer();
  await Promise.resolve();
  expect(loaded.times).toBe(0);
  await vi.advanceTimersByTimeAsync(200);
  await vi.dynamicImportSettled();
  expect(loaded.times).toBe(1);
});
