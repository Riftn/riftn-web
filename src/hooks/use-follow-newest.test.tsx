import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFollowNewest } from './use-follow-newest';

function list() {
  const el = document.createElement('div');
  Object.defineProperties(el, {
    scrollHeight: { value: 1000, configurable: true },
    clientHeight: { value: 200, configurable: true },
  });
  el.scrollTop = 800;
  const moveTo = (top: number) => act(() => { el.scrollTop = top; el.dispatchEvent(new Event('scroll')); });
  return { el, moveTo };
}

const touch = (el: Element, type: string, touches: number) => {
  const event = new Event(type, { bubbles: true });
  Object.defineProperty(event, 'touches', { value: Array(touches).fill({}) });
  act(() => { el.dispatchEvent(event); });
};

describe('useFollowNewest', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('lets go when the reader scrolls back, and follows again at the end', () => {
    const { el, moveTo } = list();
    const { result } = renderHook(() => useFollowNewest({ current: el }));
    expect(result.current.current).toBe(true);
    el.dispatchEvent(new Event('wheel'));
    moveTo(400);
    expect(result.current.current).toBe(false);
    moveTo(790);
    expect(result.current.current).toBe(true);
  });

  it('keeps following when the list moves by itself at the message cap', () => {
    const { el, moveTo } = list();
    const { result } = renderHook(() => useFollowNewest({ current: el }));
    moveTo(720);
    expect(result.current.current).toBe(true);
  });

  it('lets go on the first pixel, not only once the end is out of sight', () => {
    const { el, moveTo } = list();
    const { result } = renderHook(() => useFollowNewest({ current: el }));
    el.dispatchEvent(new Event('wheel'));
    moveTo(795);
    expect(result.current.current).toBe(false);
  });

  it('holds still under a resting finger, and follows again after a nudge', () => {
    vi.useFakeTimers();
    const { el, moveTo } = list();
    const { result } = renderHook(() => useFollowNewest({ current: el }));
    touch(el, 'touchstart', 1);
    expect(result.current.current).toBe(false);
    moveTo(780);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.current).toBe(false);
    touch(el, 'touchend', 0);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.current).toBe(true);
  });

  it('sees the finger lift even when its line has left the list', () => {
    vi.useFakeTimers();
    const { el } = list();
    const line = el.appendChild(document.createElement('div'));
    const { result } = renderHook(() => useFollowNewest({ current: el }));
    touch(line, 'touchstart', 1);
    line.remove();
    touch(line, 'touchend', 0);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.current).toBe(true);
  });

  it('does not come back to the end while the reader is up the list', () => {
    vi.useFakeTimers();
    const { el, moveTo } = list();
    const { result } = renderHook(() => useFollowNewest({ current: el }));
    touch(el, 'touchstart', 1);
    touch(el, 'touchmove', 1);
    moveTo(500);
    touch(el, 'touchend', 0);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current.current).toBe(false);
  });
});
