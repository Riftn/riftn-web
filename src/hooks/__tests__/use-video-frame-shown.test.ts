import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useVideoFrameShown } from '../use-video-frame-shown';

function player({ currentTime = 0, readyState = 0 } = {}) {
  const video = document.createElement('video');
  let paint: (() => void) | null = null;
  Object.defineProperty(video, 'readyState', { value: readyState });
  Object.defineProperty(video, 'currentTime', { value: currentTime });
  Object.assign(video, {
    requestVideoFrameCallback: (callback: () => void) => { paint = callback; return 1; },
    cancelVideoFrameCallback: () => { paint = null; },
  });
  return { ref: { current: video }, video, paint: () => act(() => paint?.()) };
}

describe('useVideoFrameShown', () => {
  it('waits for the first painted frame', () => {
    const { ref, paint } = player();
    const { result } = renderHook(() => useVideoFrameShown(ref, true));
    expect(result.current).toBe(false);
    paint();
    expect(result.current).toBe(true);
  });

  it('is true at once for a paused clip handed over part way through', () => {
    const { ref } = player({ currentTime: 12, readyState: 4 });
    const { result } = renderHook(() => useVideoFrameShown(ref, true));
    expect(result.current).toBe(true);
  });

  it('brings the cover back when the media is taken off, until the next frame', () => {
    const { ref, video, paint } = player();
    const { result } = renderHook(() => useVideoFrameShown(ref, true));
    paint();
    act(() => { video.dispatchEvent(new Event('emptied')); });
    expect(result.current).toBe(false);
    paint();
    expect(result.current).toBe(true);
  });

  it('brings the cover back when another card takes the player', () => {
    const { ref, paint } = player();
    const { result, rerender } = renderHook(({ holds }) => useVideoFrameShown(ref, holds), { initialProps: { holds: true } });
    paint();
    rerender({ holds: false });
    expect(result.current).toBe(false);
  });
});
