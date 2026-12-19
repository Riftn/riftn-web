import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_DOUBLE_TAP_MS, liveTapZone, useLiveTapGestures } from './use-live-tap-gestures';

describe('live tap gestures', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const setup = () => {
    const toggle = vi.fn();
    const jump = vi.fn();
    const onOutside = vi.fn();
    const hook = renderHook(() => useLiveTapGestures({ toggle, jump, onOutside }));
    return { toggle, jump, onOutside, tap: (x: number, y = 500) => act(() => hook.result.current.tap(x, y, 300, 1000)), hook };
  };

  it('splits the picture into a middle band and the rest', () => {
    expect(liveTapZone(500, 1000)).toBe('band');
    expect(liveTapZone(100, 1000)).toBe('outside');
    expect(liveTapZone(900, 1000)).toBe('outside');
  });

  it('one tap in the middle pauses at once', () => {
    const { toggle, tap } = setup();
    tap(150);
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it('one tap on a side pauses after the double tap window', () => {
    const { toggle, jump, tap } = setup();
    tap(20);
    expect(toggle).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(LIVE_DOUBLE_TAP_MS + 10); });
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(jump).not.toHaveBeenCalled();
  });

  it('a double tap on a side jumps, and more taps keep jumping', () => {
    const { toggle, jump, tap, hook } = setup();
    tap(20); tap(20);
    expect(jump).toHaveBeenLastCalledWith(-1);
    tap(20);
    expect(jump).toHaveBeenCalledTimes(2);
    expect(hook.result.current.seekFlash?.total).toBe(20);
    tap(280); tap(280);
    expect(jump).toHaveBeenLastCalledWith(1);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(toggle).not.toHaveBeenCalled();
  });

  it('taps above or below the band go to the caller', () => {
    const { toggle, onOutside, tap } = setup();
    tap(150, 50);
    expect(onOutside).toHaveBeenCalledTimes(1);
    expect(toggle).not.toHaveBeenCalled();
  });
});
