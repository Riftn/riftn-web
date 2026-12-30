import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { qualitySession, useAutoLight, useLightRetry } from './use-auto-light';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('ignores duplicate waits and only counts nearby interruptions', () => {
  let time = 0;
  const session = qualitySession(() => time);
  expect(session.stall()).toBe(false);
  time += 500;
  expect(session.stall()).toBe(false);
  time += 4 * 60_000;
  expect(session.stall()).toBe(false);
  time += 2 * 60_000;
  expect(session.stall()).toBe(true);
});

it('requires sustained playback and allows only one automatic upgrade', () => {
  let time = 0;
  const session = qualitySession(() => time);
  for (let i = 0; i < 17; i++) expect(session.sample(true)).toBe(false);
  expect(session.sample(false)).toBe(false);
  for (let i = 0; i < 17; i++) expect(session.sample(true)).toBe(false);
  session.stall();
  for (let i = 0; i < 17; i++) expect(session.sample(true)).toBe(false);
  expect(session.sample(true)).toBe(true);
  session.upgraded();
  for (let i = 0; i < 36; i++) expect(session.sample(true)).toBe(false);
  time += 3000;
  expect(session.stall()).toBe(false);
  // One stop on the full picture is enough to go back.
  time += 4 * 60_000;
  expect(session.stall()).toBe(true);
});

it('stops looking after the line was too slow twice', () => {
  const session = qualitySession();
  session.tooSlow();
  for (let i = 0; i < 17; i++) session.sample(true);
  expect(session.sample(true)).toBe(true);
  session.tooSlow();
  for (let i = 0; i < 36; i++) expect(session.sample(true)).toBe(false);
});

const live = (id: string) => `https://x/${id}-lo/index.m3u8`;

it('leaves a live alone when its picture comes in time, or nobody is waiting for it', async () => {
  let picture = false;
  const quick = renderHook(() => useAutoLight(live('a'), false, () => picture, () => !picture));
  await act(async () => { vi.advanceTimersByTime(3000); });
  picture = true;
  await act(async () => { vi.advanceTimersByTime(20_000); });
  expect(quick.result.current.wanted).toBe(false);
  const paused = renderHook(() => useAutoLight(live('b'), false, () => false, () => false));
  await act(async () => { vi.advanceTimersByTime(20_000); });
  expect(paused.result.current.wanted).toBe(false);
});

it('asks for the lighter picture when a live will not start, and right away on the next one', async () => {
  const slow = renderHook(() => useAutoLight(live('c'), false, () => false, () => true));
  await act(async () => { vi.advanceTimersByTime(3000); });
  expect(slow.result.current.wanted).toBe(false);
  await act(async () => { vi.advanceTimersByTime(1000); });
  expect(slow.result.current.wanted).toBe(true);
  slow.unmount();
  const next = renderHook(() => useAutoLight(live('d'), false, () => false, () => true));
  expect(next.result.current.wanted).toBe(true);
  next.unmount();
  await act(async () => { vi.advanceTimersByTime(11 * 60_000); });
  const later = renderHook(() => useAutoLight(live('e'), false, () => false, () => true));
  expect(later.result.current.wanted).toBe(false);
});

it('tries a broken light copy again, further apart each time, and starts over on another live', async () => {
  const { result, rerender } = renderHook(({ url }) => useLightRetry(url), { initialProps: { url: live('f') } });
  const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
  await act(async () => result.current.failed());
  expect(result.current.blocked()).toBe(true);
  await wait(8_000);
  expect(result.current.blocked()).toBe(false);
  expect(result.current.attempt).toBe(1);
  await act(async () => result.current.failed());
  await wait(8_000);
  expect(result.current.blocked()).toBe(true);
  await wait(7_000);
  expect(result.current.attempt).toBe(2);
  // A copy that played for over a minute has earned a quick return.
  result.current.started();
  await wait(61_000);
  await act(async () => result.current.failed());
  await wait(8_000);
  expect(result.current.attempt).toBe(3);
  await act(async () => result.current.failed());
  rerender({ url: live('g') });
  expect(result.current.blocked()).toBe(false);
  await wait(60_000);
  expect(result.current.attempt).toBe(3);
});
