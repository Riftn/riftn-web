import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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

describe('useFollowNewest', () => {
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
});
