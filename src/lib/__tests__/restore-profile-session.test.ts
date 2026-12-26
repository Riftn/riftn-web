import { afterEach, expect, it, vi } from 'vitest';
import { restoreProfileSession } from '../restore-profile-session';

const restored = (id: string) => Promise.resolve({ data: { session: { user: { id } } }, error: null });

afterEach(() => vi.useRealTimers());

it('rejects a resolved offline error and accepts a confirmed retry for the same account', async () => {
  const offline = Promise.resolve({ data: { session: null }, error: new Error('offline') });
  await expect(restoreProfileSession(offline, 'A')).rejects.toThrow('offline');
  await expect(restoreProfileSession(restored('A'), 'A')).resolves.toBeUndefined();
});

it('rejects a missing session or another account', async () => {
  const missing = Promise.resolve({ data: { session: null }, error: null });
  await expect(restoreProfileSession(missing, 'A')).rejects.toThrow();
  await expect(restoreProfileSession(restored('B'), 'A')).rejects.toThrow();
});

it('bounds a stalled attempt and clears the timer before a retry', async () => {
  vi.useFakeTimers();
  const pending = restoreProfileSession(new Promise<never>(() => {}), 'A');
  const failure = expect(pending).rejects.toThrow('timed out');
  await vi.advanceTimersByTimeAsync(10_000);
  await failure;
  await restoreProfileSession(restored('A'), 'A');
  expect(vi.getTimerCount()).toBe(0);
});
