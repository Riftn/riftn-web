import { afterEach, describe, expect, it, vi } from 'vitest';
import { nativeLiveEdge, openNativeLiveSteady, watchLiveProgress } from './stall-watchdog';

function fakeVideo() {
  return { currentTime: 0, paused: false, getVideoPlaybackQuality: () => ({ totalVideoFrames: 0, droppedVideoFrames: 0 }) } as unknown as HTMLVideoElement & { currentTime: number; paused: boolean };
}

describe('watchLiveProgress', () => {
  afterEach(() => vi.useRealTimers());

  it('reports a frozen picture and counts repeats', () => {
    vi.useFakeTimers();
    const video = fakeVideo();
    const onStall = vi.fn();
    const stop = watchLiveProgress(video, { stallMs: 6000, onStall });
    vi.advanceTimersByTime(6000);
    expect(onStall).toHaveBeenLastCalledWith(1);
    vi.advanceTimersByTime(6000);
    expect(onStall).toHaveBeenLastCalledWith(2);
    stop();
  });

  it('stays quiet while the clock moves or the video is paused', () => {
    vi.useFakeTimers();
    const video = fakeVideo();
    const onStall = vi.fn();
    const stop = watchLiveProgress(video, { stallMs: 4000, onStall });
    for (let i = 0; i < 5; i++) { video.currentTime += 2; vi.advanceTimersByTime(2000); }
    video.paused = true;
    vi.advanceTimersByTime(20000);
    expect(onStall).not.toHaveBeenCalled();
    stop();
  });

  it('catches a frozen WebRTC picture even when audio and dropped frames advance', () => {
    vi.useFakeTimers();
    const video = fakeVideo();
    const quality = { totalVideoFrames: 20, droppedVideoFrames: 0 } as VideoPlaybackQuality;
    video.getVideoPlaybackQuality = () => quality;
    const onStall = vi.fn();
    const stop = watchLiveProgress(video, { stallMs: 6000, onStall, preferVideoFrames: () => true });
    for (let i = 0; i < 3; i++) {
      video.currentTime += 2;
      Object.assign(quality, { totalVideoFrames: 21 + i, droppedVideoFrames: 1 + i });
      vi.advanceTimersByTime(2000);
    }
    expect(onStall).toHaveBeenCalledExactlyOnceWith(1);
    stop();
  });

  it('uses the clock when WebRTC does not expose a frame count', () => {
    vi.useFakeTimers();
    const video = fakeVideo();
    const onStall = vi.fn();
    const stop = watchLiveProgress(video, { stallMs: 6000, onStall, preferVideoFrames: () => true });
    for (let i = 0; i < 3; i++) {
      video.currentTime += 2;
      vi.advanceTimersByTime(2000);
    }
    expect(onStall).not.toHaveBeenCalled();
    stop();
  });

  it('checks a floating video while its tab is hidden', () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const video = Object.assign(fakeVideo(), { webkitPresentationMode: 'inline' });
    const onStall = vi.fn();
    const stop = watchLiveProgress(video, { stallMs: 6000, onStall, watchInPictureInPicture: true });
    try {
      vi.advanceTimersByTime(6000);
      expect(onStall).not.toHaveBeenCalled();
      video.webkitPresentationMode = 'picture-in-picture';
      vi.advanceTimersByTime(6000);
      expect(onStall).toHaveBeenCalledOnce();
    } finally {
      stop();
      visibility.mockRestore();
    }
  });

  it('recovers a player that stayed paused after handoff, but respects an intentional pause', () => {
    vi.useFakeTimers();
    const video = fakeVideo();
    video.paused = true;
    let wantsPlayback = true;
    const onStall = vi.fn();
    const stop = watchLiveProgress(video, {
      stallMs: 6000,
      shouldWatch: () => wantsPlayback,
      watchWhilePaused: true,
      onStall,
    });
    vi.advanceTimersByTime(6000);
    expect(onStall).toHaveBeenCalledOnce();
    wantsPlayback = false;
    vi.advanceTimersByTime(12000);
    expect(onStall).toHaveBeenCalledOnce();
    stop();
  });
});

it('does not mistake a reset, a recovery seek or a frozen frame for resumed video', () => {
  vi.useFakeTimers();
  const video = Object.assign(fakeVideo(), { seeking: false });
  let count = 20;
  video.getVideoPlaybackQuality = () => ({ totalVideoFrames: count, droppedVideoFrames: 0 }) as VideoPlaybackQuality;
  const onProgress = vi.fn();
  const onStall = vi.fn();
  const stop = watchLiveProgress(video, { stallMs: 4000, onStall, onProgress, preferVideoFrames: () => true });
  try {
    count = 10;
    video.currentTime += 1;
    vi.advanceTimersByTime(4000);
    expect(onStall).toHaveBeenCalledWith(1);
    video.seeking = true;
    count++;
    vi.advanceTimersByTime(2000);
    expect(onProgress).not.toHaveBeenCalled();
    video.seeking = false;
    count++;
    vi.advanceTimersByTime(2000);
    expect(onProgress).toHaveBeenCalledOnce();
  } finally {
    stop();
    vi.useRealTimers();
  }
});

describe('openNativeLiveSteady', () => {
  const loaded = (length: number, extra: Partial<HTMLVideoElement> = {}) => Object.assign(new EventTarget(), {
    currentTime: length, currentSrc: 'https://live.example/a/index.m3u8', srcObject: null,
    seekable: { length: 1, start: () => 0, end: () => length }, ...extra,
  }) as unknown as HTMLVideoElement;
  const ready = (video: HTMLVideoElement) => video.dispatchEvent(new Event('loadedmetadata'));

  it('opens behind the edge on every load, at the place the player calls live', () => {
    const video = loaded(60);
    const stop = openNativeLiveSteady(video);
    ready(video);
    expect(video.currentTime).toBe(56);
    expect(video.currentTime).toBe(nativeLiveEdge(video));
    video.currentTime = 60;
    ready(video);
    expect(video.currentTime).toBe(56);
    stop();
    video.currentTime = 60;
    ready(video);
    expect(video.currentTime).toBe(60);
  });

  it('leaves a new live, a rewound viewer, WebRTC and hls.js where they are', () => {
    const cases: [HTMLVideoElement, (() => boolean)?][] = [
      [loaded(5)],
      [loaded(60), () => true],
      [loaded(60, { srcObject: {} as MediaStream })],
      [loaded(60, { currentSrc: 'blob:https://riftn.com/1' })],
    ];
    for (const [video, isElsewhere] of cases) {
      const before = video.currentTime;
      openNativeLiveSteady(video, isElsewhere);
      ready(video);
      expect(video.currentTime).toBe(before);
    }
  });
});
