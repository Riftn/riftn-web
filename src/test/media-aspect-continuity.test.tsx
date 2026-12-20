import { act, render, renderHook } from '@testing-library/react';
import { createElement } from 'react';
import type { LiveStream } from '@/types/feed.types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitReplayPoster, isWideVideoPost, rememberPosterAspect, rememberVideoAspect, streamPostAspect, useCompactLiveAspect, useMediaAspect } from '@/hooks/use-media-aspect';

afterEach(() => vi.unstubAllGlobals());

describe('feed video dimensions', () => {
  it('uses the recording shape over a wide cover and resets when a tile changes', () => {
    const stream = { isLive: false, thumbnail: 'compact-wide', replayUrl: 'compact-phone' } as LiveStream;
    rememberPosterAspect(stream.thumbnail, 16 / 9);
    rememberVideoAspect('replay:compact-phone', 9 / 16);
    const view = renderHook((row: LiveStream) => useCompactLiveAspect(row), { initialProps: stream });
    expect(view.result.current.aspectRatio).toBe(9 / 16);
    view.rerender({ ...stream, replayUrl: 'compact-other' });
    expect(view.result.current.aspectRatio).toBe(16 / 9);
    view.rerender({ ...stream, isLive: true });
    expect(view.result.current.aspectRatio).toBe(16 / 9);
  });

  it('only observes public replay tiles and disconnects on cleanup', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      observe = observe;
      disconnect = disconnect;
    });
    function Tile({ stream }: { stream: LiveStream }) {
      const { ref } = useCompactLiveAspect<HTMLDivElement>(stream);
      return createElement('div', { ref });
    }
    const stream = { isLive: false, thumbnail: 'compact-wide', replayUrl: 'compact-public' } as LiveStream;
    const view = render(createElement(Tile, { stream: { ...stream, isPPV: true } }));
    expect(observe).not.toHaveBeenCalled();
    view.rerender(createElement(Tile, { stream }));
    expect(observe).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('fills a portrait replay with its wide cover until playback or a seek', () => {
    const key = 'replay:portrait-cover';
    rememberPosterAspect('wide-still', 16 / 9);
    expect(fitReplayPoster(streamPostAspect(key), false)).toBe(true);
    const view = renderHook(() => useMediaAspect('wide-still', 720 / 1280, undefined, key));
    expect(fitReplayPoster(view.result.current, false, 0)).toBe(true);
    expect(fitReplayPoster(view.result.current, true, 0)).toBe(false);
    expect(fitReplayPoster(view.result.current, false, 7)).toBe(false);
    expect(fitReplayPoster(16 / 9, false)).toBe(false);
  });

  it('uses the rendered poster before a slower thumbnail probe, then trusts playback', () => {
    const images: Array<{ onload: () => void }> = [];
    vi.stubGlobal('Image', class {
      naturalWidth = 160;
      naturalHeight = 90;
      onload = () => {};
      constructor() { images.push(this); }
    });
    const view = renderHook(({ played }) => useMediaAspect('rendered-replay', played, undefined, 'replay-one'),
      { initialProps: { played: null as number | null } });
    rememberPosterAspect('rendered-replay', 9 / 16);
    view.rerender({ played: null });
    expect(view.result.current).toBe(9 / 16);
    act(() => images[0].onload());
    expect(view.result.current).toBe(9 / 16);
    view.rerender({ played: 4 / 3 });
    expect(view.result.current).toBe(4 / 3);
  });

  it('uses a rotation-aware upload before an old cached track and skips a redundant probe', () => {
    const probe = vi.fn();
    vi.stubGlobal('Image', probe);
    rememberVideoAspect('upright-upload', 16 / 9);
    const view = renderHook(() => useMediaAspect('custom-still', null, undefined, 'upright-upload', 9 / 16, true));
    expect(view.result.current).toBe(9 / 16);
    expect(probe).not.toHaveBeenCalled();
  });

  it('keeps the video shape after its player unmounts and its cover URL changes', () => {
    rememberVideoAspect('portrait', 9 / 16);
    const view = renderHook(({ poster }) => useMediaAspect(poster, null, undefined, 'portrait'), {
      initialProps: { poster: 'cover-small' },
    });
    expect(view.result.current).toBe(9 / 16);
    view.rerender({ poster: 'cover-large' });
    expect(view.result.current).toBe(9 / 16);
    view.unmount();
    const reopened = renderHook(() => useMediaAspect('custom-wide-cover', null, undefined, 'portrait'));
    expect(reopened.result.current).toBe(9 / 16);
  });

  it('does not carry a previous poster measurement onto a different post', () => {
    const images: Array<{ onload: () => void }> = [];
    vi.stubGlobal('Image', class {
      naturalWidth = 900;
      naturalHeight = 1600;
      onload = () => {};
      constructor() { images.push(this); }
    });
    const view = renderHook(({ poster, id }) => useMediaAspect(poster, null, undefined, id), {
      initialProps: { poster: 'first-cover', id: 'first-post' },
    });
    act(() => images[0].onload());
    expect(view.result.current).toBe(9 / 16);
    view.rerender({ poster: 'second-cover', id: 'second-post' });
    expect(view.result.current).toBe(16 / 9);
  });

  it('keeps a stored shown shape when the cover is another shape', () => {
    const images: Array<{ onload: () => void }> = [];
    vi.stubGlobal('Image', class {
      naturalWidth = 1600;
      naturalHeight = 900;
      onload = () => {};
      constructor() { images.push(this); }
    });
    // A tall clip with a custom wide cover: the frame stays tall and the cover is never probed.
    const shown = renderHook(() => useMediaAspect('wide-cover-on-tall-clip', null, undefined, 'tall-shown', 9 / 16, true));
    expect(shown.result.current).toBe(9 / 16);
    expect(images).toHaveLength(0);
    // A size stored before rotation was applied still gives way to the cover.
    const older = renderHook(() => useMediaAspect('wide-cover-older-size', null, undefined, 'tall-older', 9 / 16, false));
    act(() => images[0].onload());
    expect(older.result.current).toBe(16 / 9);
  });

  it('holds the stored shape when the playing rendition is a few pixels off', () => {
    const view = renderHook(({ intrinsic }) => useMediaAspect(null, intrinsic, undefined, 'near-shape', 394 / 700, true), {
      initialProps: { intrinsic: null as number | null },
    });
    expect(view.result.current).toBe(394 / 700);
    view.rerender({ intrinsic: 360 / 640 });
    expect(view.result.current).toBe(394 / 700);
  });
});

describe('desktop video post layout', () => {
  it('reserves the discussion on a cold open and keeps it for all landscape ratios', () => {
    expect(isWideVideoPost('cold')).toBe(true);
    expect(isWideVideoPost('cold', 16 / 9)).toBe(true);
    expect(isWideVideoPost('cold', 6 / 5)).toBe(true);
    expect(isWideVideoPost('cold', 1)).toBe(false);
    expect(isWideVideoPost('cold', 9 / 16)).toBe(false);
  });

  it('prefers playback over coded rotation and remembers the result only for this post', () => {
    expect(isWideVideoPost('rotated', 9 / 16, 16 / 9)).toBe(true);
    rememberVideoAspect('rotated', 16 / 9);
    expect(isWideVideoPost('rotated', 9 / 16)).toBe(true);
    expect(isWideVideoPost('other-post', 9 / 16)).toBe(false);
    expect(isWideVideoPost('rotated', 16 / 9, 9 / 16)).toBe(false);
  });
});
