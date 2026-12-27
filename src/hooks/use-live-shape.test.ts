import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { isLiveCapture, knownLiveAspect, rememberLiveAspect, useLiveShape } from './use-media-aspect';

const capture = (id: string) => `https://cdn.example/live/thumbnails/${id}-1797908088205.jpg`;
const id = (n: number) => String(n).padStart(24, 'a');

afterEach(() => vi.unstubAllGlobals());

it('trusts an ingest capture and not an uploaded cover', () => {
  expect(isLiveCapture(capture(id(1)))).toBe(true);
  expect(isLiveCapture('https://cdn.example/live/thumbnails/my-cover.jpg')).toBe(false);
  expect(isLiveCapture(undefined)).toBe(false);
});

it('prefers what a player showed, then the stored size', () => {
  const stream = { streamId: id(2), frameAspect: 16 / 9, capture: undefined };
  expect(renderHook(() => useLiveShape(stream)).result.current).toBe(16 / 9);
  rememberLiveAspect(id(2), 9 / 16);
  expect(renderHook(() => useLiveShape(stream)).result.current).toBe(9 / 16);
  expect(renderHook(() => useLiveShape(stream, false)).result.current).toBeUndefined();
});

it('follows a broadcast that turned after a player last showed it', () => {
  rememberLiveAspect(id(4), 9 / 16);
  const at = (ms: number) => `live/thumbnails/${id(4)}-${Date.now() + ms}.jpg`;
  expect(knownLiveAspect({ streamId: id(4), frameAspect: 16 / 9, capture: at(-60_000) })).toBe(9 / 16);
  expect(knownLiveAspect({ streamId: id(4), frameAspect: 16 / 9, capture: at(60_000) })).toBe(16 / 9);
});

it('does not open a live in the shape saved on an earlier visit', () => {
  localStorage.setItem('video-aspects-v1', JSON.stringify([[`live:${id(5)}`, 9 / 16]]));
  expect(knownLiveAspect({ streamId: id(5), frameAspect: 16 / 9 })).toBe(16 / 9);
});

it('reads the capture when nothing else is known', async () => {
  const made: { onload?: () => void }[] = [];
  vi.stubGlobal('Image', class {
    onload?: () => void;
    naturalWidth = 160;
    naturalHeight = 90;
    src = '';
    constructor() { made.push(this); }
  });
  const stream = { streamId: id(3), capture: capture(id(3)) };
  const { result } = renderHook(() => useLiveShape(stream));
  expect(result.current).toBeUndefined();
  await act(async () => made[0].onload!());
  expect(result.current).toBeCloseTo(16 / 9);
});
