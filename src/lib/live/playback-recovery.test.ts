import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { limitLiveWarnings, liveIncidents, liveRetry, retryDelay } from './playback-recovery';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('coalesces simultaneous failures and cancels stale retries after recovery or teardown', () => {
  const reload = vi.fn();
  const retry = liveRetry(() => true);
  retry.schedule(reload);
  retry.schedule(reload);
  expect(retry.failures).toBe(1);
  vi.advanceTimersByTime(500);
  expect(reload).toHaveBeenCalledOnce();
  retry.schedule(reload);
  retry.progress();
  expect(retry.failures).toBe(0);
  retry.schedule(reload);
  retry.cancel();
  vi.advanceTimersByTime(10_000);
  expect(reload).toHaveBeenCalledOnce();
});

it('continues past a long outage with a bounded delay, respecting pauses and network return', () => {
  const reload = vi.fn();
  let wanted = true;
  const retry = liveRetry(() => wanted);
  for (let i = 0; i < 30; i++) {
    retry.schedule(reload);
    vi.advanceTimersByTime(8000);
  }
  retry.schedule(reload);
  wanted = false;
  vi.advanceTimersByTime(8000);
  expect(reload).toHaveBeenCalledTimes(30);
  wanted = true;
  retry.schedule(reload);
  retry.run();
  vi.advanceTimersByTime(8000);
  expect(reload).toHaveBeenCalledTimes(31);
});

it('records one interruption across transports and measures the time until progress', () => {
  const report = vi.fn();
  const log = liveIncidents(report);
  log.progress();
  vi.advanceTimersByTime(20 * 60_000);
  log.interrupt({ transport: 'webrtc', reason: 'frozen picture' });
  log.interrupt({ transport: 'hls', reason: 'manifestLoadError', httpStatus: 404 });
  vi.advanceTimersByTime(5000);
  log.progress();
  log.progress();
  log.close();
  expect(report).toHaveBeenCalledTimes(2);
  expect(report).toHaveBeenLastCalledWith('recovered', expect.objectContaining({
    transport: 'webrtc', hadProgress: true, attempts: 2, interruptionMs: 5000,
  }));
});

it('distinguishes leaving during startup from a recovered playback failure', () => {
  const report = vi.fn();
  const log = liveIncidents(report);
  log.interrupt({ transport: 'native_hls', reason: 'media-error' });
  log.close();
  expect(report).toHaveBeenLastCalledWith('unresolved', expect.objectContaining({ hadProgress: false }));
});

it('limits bursts per warning without masking a different issue', () => {
  const allow = limitLiveWarnings();
  expect(allow('fragGap')).toBe(true);
  expect(allow('fragGap')).toBe(false);
  expect(allow('bufferStalledError')).toBe(true);
  vi.advanceTimersByTime(30_000);
  expect(allow('fragGap')).toBe(true);
});

it('asks every two seconds at first and slows down after half a minute', () => {
  expect([0, 1, 2, 3, 13].map(retryDelay)).toEqual([500, 1000, 2000, 2000, 2000]);
  expect(retryDelay(14)).toBe(8000);
});
