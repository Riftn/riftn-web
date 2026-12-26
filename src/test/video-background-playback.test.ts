import { afterEach, describe, expect, it, vi } from 'vitest';
import { videoPlaybackManager } from '../lib/video-playback-manager';
import { visualActivity } from '../lib/visual-activity';
import { isVideoOutsideFeed } from '../lib/video-background-playback';

afterEach(() => vi.restoreAllMocks());

describe('background video playback', () => {
  it('keeps playback when the browser is minimized', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    expect(isVideoOutsideFeed(document.createElement('video'))).toBe(true);
  });

  it('protects only the video in picture in picture', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const video = document.createElement('video');
    Object.defineProperty(document, 'pictureInPictureElement', { configurable: true, get: () => video });
    expect(isVideoOutsideFeed(video)).toBe(true);
    expect(isVideoOutsideFeed(document.createElement('video'))).toBe(false);
    expect(isVideoOutsideFeed(null)).toBe(false);
    delete (document as any).pictureInPictureElement;
  });

  it('allows ordinary scroll-away pausing in the foreground', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    expect(isVideoOutsideFeed(document.createElement('video'))).toBe(false);
  });
});

it('keeps the active player on blur but still pauses it for a call or an explicit stop', () => {
  vi.useFakeTimers();
  const video = document.createElement('video');
  Object.defineProperty(video, 'paused', { value: false });
  video.dataset.userStarted = 'true';
  const manual = vi.fn();
  const preview = vi.fn();
  videoPlaybackManager.register('manual', manual, undefined, undefined, () => video);
  videoPlaybackManager.register('preview', preview);
  try {
    videoPlaybackManager.play('manual');
    visualActivity.setFocused(false);
    videoPlaybackManager.pauseAll('activity');
    expect(manual).not.toHaveBeenCalled();
    expect(preview).toHaveBeenCalledOnce();
    expect(videoPlaybackManager.getCurrentlyPlayingId()).toBe('manual');
    expect(isVideoOutsideFeed(video)).toBe(false);
    videoPlaybackManager.pauseAll();
    expect(manual).toHaveBeenCalledOnce();
    visualActivity.setCall(true, true);
    videoPlaybackManager.pauseAll('activity');
    expect(manual).toHaveBeenCalledTimes(2);
  } finally {
    videoPlaybackManager.unregister('manual');
    videoPlaybackManager.unregister('preview');
    visualActivity.setCall(false, false);
    visualActivity.setFocused(true);
    vi.advanceTimersByTime(250);
    vi.useRealTimers();
  }
});
