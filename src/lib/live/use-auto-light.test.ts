import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { qualitySession, useAutoLight } from './use-auto-light';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('ignores duplicate waits and only counts nearby interruptions', () => {
  let time = 0;
  const session = qualitySession(() => time);
  expect(session.stall()).toBe(false);
  time += 500;
  expect(session.stall()).toBe(false);
  time += 31000;
  expect(session.stall()).toBe(false);
  time += 3000;
  expect(session.stall()).toBe(true);
});

it('requires sustained playback and allows only one automatic upgrade', () => {
  const session = qualitySession();
  for (let i = 0; i < 17; i++) expect(session.sample(true)).toBe(false);
  expect(session.sample(false)).toBe(false);
  for (let i = 0; i < 17; i++) expect(session.sample(true)).toBe(false);
  session.stall();
  for (let i = 0; i < 17; i++) expect(session.sample(true)).toBe(false);
  expect(session.sample(true)).toBe(true);
  session.upgraded();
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
