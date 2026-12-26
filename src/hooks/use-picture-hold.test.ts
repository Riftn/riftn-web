import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PICTURE_HOLD_MS, usePictureHold } from './use-picture-hold';

const at = (clientX = 100, clientY = 100) => ({ isPrimary: true, button: 0, clientX, clientY }) as unknown as React.PointerEvent;

describe('hold on a live picture', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const setup = (enabled = true) => {
    const onHold = vi.fn();
    const hook = renderHook(() => usePictureHold(enabled, onHold));
    return { onHold, hold: hook.result.current };
  };
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it('opens once held, and marks the click that follows as not a tap', () => {
    const { onHold, hold } = setup();
    hold.bind!.onPointerDown(at());
    wait(PICTURE_HOLD_MS);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(hold.held()).toBe(true);
    hold.bind!.onPointerUp();
    hold.bind!.onPointerDown(at());
    expect(hold.held()).toBe(false);
  });

  it('leaves taps and swipes alone', () => {
    const { onHold, hold } = setup();
    hold.bind!.onPointerDown(at());
    wait(PICTURE_HOLD_MS - 100);
    hold.bind!.onPointerUp();
    wait(PICTURE_HOLD_MS);
    hold.bind!.onPointerDown(at());
    hold.bind!.onPointerMove(at(100, 130));
    wait(PICTURE_HOLD_MS);
    expect(onHold).not.toHaveBeenCalled();
    expect(hold.held()).toBe(false);
  });

  it('is off away from phones', () => {
    expect(setup(false).hold.bind).toBeUndefined();
  });
});
