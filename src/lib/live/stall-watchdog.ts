/**
 * Frozen live picture detection
 * =============================
 * A live player can stop moving without a single event saying so. iOS
 * Safari's native HLS sits on `waiting` for good after a missed playlist
 * refresh, and a WebRTC session can stay "connected" while no frame arrives.
 * The viewer sees a still picture and nothing ever recovers it.
 *
 * This watches the element instead of its events: while the video is meant to
 * be running (not paused, with a visible playback surface) it checks every couple of seconds
 * whether the media made progress. When it has not for
 * `stallMs`, `onStall` gets called with how many stalls in a row this is, so
 * the caller can escalate (jump to live edge first, reload after).
 */
import { isVideoInPictureInPicture } from '@/lib/picture-in-picture';

export interface LiveStallWatchOptions {
  /** How long without progress counts as frozen. */
  stallMs: number;
  /** Called on each freeze; `count` is 1 for the first in a row. */
  onStall: (count: number) => void;
  onProgress?: () => void;
  /** Extra gate, e.g. "playback was requested". Defaults to always. */
  shouldWatch?: () => boolean;
  /** WebRTC can keep its audio clock moving while the picture is frozen. */
  preferVideoFrames?: () => boolean;
  /** Check a visible system PiP window even while its tab is hidden. */
  watchInPictureInPicture?: boolean;
  /** The caller tracks playback intent, including a start that never took. */
  watchWhilePaused?: boolean;
}

const CHECK_EVERY_MS = 2000;

function presentedFrames(video: HTMLVideoElement): number | null {
  try {
    const quality = video.getVideoPlaybackQuality?.();
    // Some browsers expose the method but do not count frames for WebRTC.
    if (!quality || quality.totalVideoFrames === 0) return null;
    return quality.totalVideoFrames - quality.droppedVideoFrames;
  } catch {
    return null;
  }
}

export function watchLiveProgress(
  video: HTMLVideoElement,
  {
    stallMs, onStall, onProgress, shouldWatch, preferVideoFrames,
    watchInPictureInPicture = false, watchWhilePaused = false,
  }: LiveStallWatchOptions,
): () => void {
  let lastTime = video.currentTime;
  let lastFrames = presentedFrames(video);
  let stillFor = 0;
  let stalls = 0;

  const rebase = () => {
    lastTime = video.currentTime;
    lastFrames = presentedFrames(video);
    stillFor = 0;
  };

  const tick = () => {
    const watching =
      (watchWhilePaused || !video.paused) &&
      typeof document !== 'undefined' &&
      (document.visibilityState === 'visible' || (watchInPictureInPicture && isVideoInPictureInPicture(video))) &&
      (shouldWatch?.() ?? true);
    if (!watching) {
      rebase();
      return;
    }
    const time = video.currentTime;
    const frames = presentedFrames(video);
    const framesMoved = frames != null && (lastFrames == null || frames > lastFrames);
    const useFrames = preferVideoFrames?.() && frames != null && lastFrames != null;
    // A decoder reset or our own recovery seek is not proof of playback.
    const moved = !video.paused && !video.seeking &&
      (framesMoved || (!useFrames && time > lastTime));
    lastTime = time;
    lastFrames = frames;
    if (moved) {
      stillFor = 0;
      stalls = 0;
      onProgress?.();
      return;
    }
    stillFor += CHECK_EVERY_MS;
    if (stillFor >= stallMs) {
      stillFor = 0;
      stalls += 1;
      onStall(stalls);
    }
  };

  const id = setInterval(tick, CHECK_EVERY_MS);
  // Coming back to the page is a fresh start, not a stall that lasted the
  // whole time the tab was away.
  const onVisible = () => rebase();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    clearInterval(id);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/**
 * How far behind the newest moment Safari's own player has to stand. Any
 * closer and one late piece on an ordinary connection stops it for good: it
 * keeps downloading, never plays, and no event says so. Timed in Safari on a
 * 10 Mbit/s line: 2 s back froze again and again, 4 s back played on.
 */
export const NATIVE_LIVE_BACK_SEC = 4;

/** Where "live" is for a native HLS element: far enough back to keep playing. */
export function nativeLiveEdge(video: HTMLVideoElement): number | null {
  const ranges = video.seekable;
  if (!ranges || ranges.length === 0) return null;
  const end = ranges.end(ranges.length - 1);
  return Number.isFinite(end) && end > 0 ? Math.max(ranges.start(0), end - NATIVE_LIVE_BACK_SEC) : null;
}

/**
 * Open every live this element loads by itself at a place it can keep playing
 * from, instead of the very edge Safari picks. Covers reloads too. Returns the
 * stop. Lives through WebRTC or hls.js are left alone: they pick their own.
 */
export function openNativeLiveSteady(video: HTMLVideoElement, isElsewhere?: () => boolean): () => void {
  const onMetadata = () => {
    if (video.srcObject || video.currentSrc.startsWith('blob:') || isElsewhere?.()) return;
    const ranges = video.seekable;
    // A live that only just began has nothing further back to open on.
    if (!ranges?.length || ranges.end(ranges.length - 1) - ranges.start(0) <= NATIVE_LIVE_BACK_SEC + 2) return;
    const edge = nativeLiveEdge(video);
    if (edge != null) video.currentTime = edge;
  };
  video.addEventListener('loadedmetadata', onMetadata);
  return () => video.removeEventListener('loadedmetadata', onMetadata);
}
