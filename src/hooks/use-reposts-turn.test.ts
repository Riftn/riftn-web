import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { REPOSTS_ASK_MS, REPOSTS_HOLD_MS, useRepostsTurn } from './use-reposts-turn';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const turn = (owner: string | undefined, ready: boolean) =>
  renderHook(({ o, r }) => useRepostsTurn(o, r), { initialProps: { o: owner, r: ready } });

it('asks right behind the first posts, or on its own when they are slow', () => {
  const { result, rerender } = turn('0x1', false);
  expect(result.current.ask).toBe(false);
  rerender({ o: '0x1', r: true });
  expect(result.current.ask).toBe(true);
  const slow = turn('0x2', false);
  act(() => { vi.advanceTimersByTime(REPOSTS_ASK_MS); });
  expect(slow.result.current.ask).toBe(true);
  expect(slow.result.current.holdFor(false)).toBe(false);
});

it('holds the page for the reposts, never past the cap, and again for the next profile', () => {
  const { result, rerender } = turn('0x1', true);
  expect(result.current.holdFor(false)).toBe(true);
  expect(result.current.holdFor(true)).toBe(false);
  act(() => { vi.advanceTimersByTime(REPOSTS_HOLD_MS); });
  expect(result.current.holdFor(false)).toBe(false);
  rerender({ o: '0x2', r: true });
  expect(result.current.holdFor(false)).toBe(true);
});
