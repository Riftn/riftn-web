import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOST_HOLD_MS, useBoostHold } from './use-boost-hold';

const start = (ready: boolean, waiting: boolean) =>
  renderHook(({ ready, waiting }) => useBoostHold(ready, waiting), { initialProps: { ready, waiting } });

describe('useBoostHold', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('holds the first posts until the boosted one is here', () => {
    const { result, rerender } = start(true, true);
    expect(result.current).toBe(true);
    rerender({ ready: true, waiting: false });
    expect(result.current).toBe(false);
  });

  it('gives up after the limit', () => {
    const { result } = start(true, true);
    act(() => { vi.advanceTimersByTime(BOOST_HOLD_MS); });
    expect(result.current).toBe(false);
  });

  it('never hides posts that are already on screen', () => {
    const { result, rerender } = start(true, false);
    rerender({ ready: true, waiting: true });
    expect(result.current).toBe(false);
  });
});
