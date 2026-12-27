import { LruCache } from '@/lib/lru-cache';
/**
 * useMediaAspect
 * ==============
 * Reports the real width/height ratio of a video, so a card can size itself to
 * the clip instead of forcing every post into a 16:9 box.
 *
 * Prefer display dimensions from the video or a rotation-aware upload. A
 * poster is an estimate for older clips and recordings without metadata.
 * The rendered poster and a small probe can finish in either order.
 *
 * Results are cached per URL so one thumbnail is measured once across every
 * card and every navigation. The probe is a plain no-CORS `<img>` at the same
 * URL the card renders, so it is served from the browser cache rather than
 * costing a second download (unlike the CORS probe in use-blank-poster).
 */
import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { createMediaAspectCache } from '@/lib/media-aspect-cache';
import { cdnImage } from '@/lib/media-url';
import type { LiveStream } from '@/types/feed.types';

const cache = new LruCache<string, number>(1000);
/** Wide enough that rounding moves the ratio well under the 2% stored-size tolerance. */
const ASPECT_PROBE_WIDTH = 160;
export const getMeasuredMediaAspect = (url?: string | null) => url ? cache.get(url) ?? null : null;
export function rememberPosterAspect(url: string, ratio: number) {
  if (Number.isFinite(ratio) && ratio > 0) cache.set(url, ratio);
}
/** Measure a poster ahead of its card, so the card is laid out once. Same small copy the card would probe. */
export function warmPosterAspect(url: string): void {
  if (cache.get(url) !== undefined) return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => { if (img.naturalWidth && img.naturalHeight) rememberPosterAspect(url, img.naturalWidth / img.naturalHeight); };
  img.src = cdnImage(url, { width: ASPECT_PROBE_WIDTH });
}
const videoAspects = createMediaAspectCache(
  () => localStorage.getItem('video-aspects-v1'), value => localStorage.setItem('video-aspects-v1', value),
);

/** A cropped cover is not the shape of the player. Reserve the side panel
 * on a cold open, then use the actual clip dimensions across navigations. */
export function isWideVideoPost(key: string, stored?: number | null, intrinsic?: number | null) {
  const aspect = intrinsic ?? videoAspects.get(key) ?? stored;
  return aspect == null || aspect > 1;
}

// Stream covers are often 16:9 stills even for vertical broadcasts.
// Reserve the two equal columns until playback supplies a real measurement.
export function streamPostAspect(key: string, known?: number): number {
  return videoAspects.get(key) ?? known ?? 9 / 16;
}

// A broadcast can turn, or share another window, at any time. So its shape is
// kept with the moment it was seen, for this visit only: a shape saved for
// longer opened a wide live tall because it was tall the last time.
const liveShapes = new LruCache<string, { ratio: number; at: number }>(250);

/** Any player that shows a broadcast teaches the next one its shape. */
export function rememberLiveAspect(streamId: string, ratio: number): void {
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  liveShapes.set(streamId, { ratio, at: Date.now() });
}

/**
 * The last shape known for a broadcast: a player that showed it, unless the
 * stream carries a frame captured after that.
 */
export function knownLiveAspect({ streamId, frameAspect, capture }: Pick<LiveStream, 'streamId' | 'frameAspect' | 'capture'>): number | undefined {
  const seen = streamId ? liveShapes.get(streamId) : undefined;
  if (!seen || !frameAspect) return seen?.ratio ?? frameAspect;
  const capturedAt = Number(capture?.match(LIVE_CAPTURE)?.[1]) || 0;
  return capturedAt > seen.at ? frameAspect : seen.ratio;
}

// The ingest names its captures <stream>-<timestamp>. They have the shape of
// the broadcast. A cover the creator uploaded has no timestamp and can be any
// shape, so it is never used.
const LIVE_CAPTURE = /live\/thumbnails\/[a-f\d]{24}-(\d{13})\.(?:jpe?g|png|webp)/i;
export const isLiveCapture = (url?: string | null): url is string => !!url && LIVE_CAPTURE.test(url);

const shapeLoads = new Map<string, Promise<void>>();

/** Read a broadcast's shape off its latest capture, once per broadcast. */
export function loadLiveShape({ streamId, frameAspect, capture }: Pick<LiveStream, 'streamId' | 'frameAspect' | 'capture'>): Promise<void> {
  if (!streamId || frameAspect || !isLiveCapture(capture) || liveShapes.get(streamId)) return Promise.resolve();
  let load = shapeLoads.get(streamId);
  if (!load) {
    load = new Promise<void>((done) => {
      const img = new Image();
      img.onload = () => {
        // A player that got there first has the real answer.
        if (img.naturalWidth && img.naturalHeight && !liveShapes.get(streamId)) {
          rememberLiveAspect(streamId, img.naturalWidth / img.naturalHeight);
        }
        done();
      };
      img.onerror = () => done();
      img.src = cdnImage(capture, { width: ASPECT_PROBE_WIDTH });
    }).finally(() => shapeLoads.delete(streamId));
    shapeLoads.set(streamId, load);
  }
  return load;
}

/**
 * The shape of a broadcast before its video has loaded, so the room opens in
 * its final layout: what a player or the ingest saw last, then the picture of
 * the latest capture. Undefined while nothing is known.
 */
export function useLiveShape({ streamId, frameAspect, capture }: Pick<LiveStream, 'streamId' | 'frameAspect' | 'capture'>, enabled = true): number | undefined {
  const [, refresh] = useState(0);
  const known = enabled ? knownLiveAspect({ streamId, frameAspect, capture }) : undefined;
  const missing = enabled && !known;
  useLayoutEffect(() => {
    if (!missing) return;
    let cancelled = false;
    void loadLiveShape({ streamId, frameAspect, capture }).then(() => { if (!cancelled) refresh((n) => n + 1); });
    return () => { cancelled = true; };
  }, [missing, streamId, frameAspect, capture]);
  return known;
}

// Metadata can arrive long before Play. A wide poster must still fill the
// portrait frame during that interval. Never crop the playing recording.
export function fitReplayPoster(aspect: number, playing: boolean, position = 0): boolean {
  return aspect > 0 && aspect < 1 && !playing && position === 0;
}

export function rememberVideoAspect(key: string, ratio: number): void {
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  videoAspects.set(key, ratio);
}

/**
 * Ratios outside this band are clamped. The lower bound is full-height 9:16 —
 * a vertical clip fills the card as shot. The upper bound leaves room for
 * cinematic 2.39:1 without letting a stray measurement flatten a card to a
 * sliver.
 */
const MIN_RATIO = 9 / 16;
const MAX_RATIO = 2.4;

/**
 * Floor for the post page, which shows a clip at its real shape however thin
 * it is. Still bounded so a bad measurement can't collapse the player to a line.
 */
export const THIN_MIN_RATIO = 1 / 5;

/** Every video falls back to this until something better is known. */
export const DEFAULT_ASPECT = 16 / 9;

/** Compact Live cards have no player to correct a wide custom cover. */
export function useCompactLiveAspect<T extends HTMLElement>(stream: LiveStream) {
  const ref = useRef<T>(null);
  const url = stream.isLive ? undefined : stream.replayUrl;
  const key = url ? `replay:${url}` : undefined;
  const [poster, setPoster] = useState<{ url: string; ratio: number }>();
  const [size, setSize] = useState<{ key: string; ratio: number }>();
  const ratio = key && size?.key === key ? size.ratio : undefined;
  const known = key ? ratio ?? videoAspects.get(key) : undefined;
  const publicReplay = !stream.isPPV && !stream.isLocked && !stream.subscriberPlans?.length
    && (!stream.contentRating || stream.contentRating === 'safe');
  useEffect(() => {
    const box = ref.current;
    if (!box || !key || !url || known || !publicReplay || typeof IntersectionObserver === 'undefined') return;
    let probe: HTMLVideoElement | undefined;
    const release = () => {
      if (!probe) return;
      probe.onloadedmetadata = probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
      probe = undefined;
    };
    let disposed = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (disposed) return;
      if (!entry?.isIntersecting) { release(); return; }
      if (probe) return;
      const video = document.createElement('video');
      probe = video;
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        if (video.videoWidth && video.videoHeight) {
          const aspect = video.videoWidth / video.videoHeight;
          rememberVideoAspect(key, aspect);
          setSize({ key, ratio: aspect });
        }
        release();
      };
      video.onerror = release;
      video.src = url;
    });
    observer.observe(box);
    return () => { disposed = true; observer.disconnect(); release(); };
  }, [key, url, known, publicReplay]);
  // Read the already rendered image instead of fetching every poster in the carousel.
  const onLoadCapture = (event: SyntheticEvent<T>) => {
    const image = event.target;
    if (!url || known || !stream.thumbnail || !(image instanceof HTMLImageElement)) return;
    if (!image.naturalWidth || !image.naturalHeight) return;
    const aspect = image.naturalWidth / image.naturalHeight;
    rememberPosterAspect(stream.thumbnail, aspect);
    setPoster({ url: stream.thumbnail, ratio: aspect });
  };
  const fallback = poster?.url === stream.thumbnail ? poster?.ratio : getMeasuredMediaAspect(stream.thumbnail);
  const aspectRatio = clampAspect(known ?? (url ? fallback : null) ?? DEFAULT_ASPECT);
  return { ref, aspectRatio, onLoadCapture };
}

export function clampAspect(ratio: number, minRatio: number = MIN_RATIO): number {
  if (!Number.isFinite(ratio) || ratio <= 0) return DEFAULT_ASPECT;
  return Math.min(MAX_RATIO, Math.max(minRatio, ratio));
}

/**
 * @param posterUrl thumbnail to measure
 * @param intrinsic ratio read off the `<video>` once metadata loaded, if any
 * @param minRatio narrowest shape allowed; defaults to 9:16
 * @param stored width/height probed at upload (lib/video-aspect), used until measured
 * @param storedShown the stored size is the shape as shown, so only the clip itself outranks it
 * @returns a clamped width/height ratio, never null — 16:9 until measured
 */
export function useMediaAspect(
  posterUrl?: string | null,
  intrinsic?: number | null,
  minRatio: number = MIN_RATIO,
  mediaKey?: string,
  stored?: number | null,
  storedShown = false,
): number {
  const [measured, setMeasured] = useState<{ url: string; ratio: number } | null>(null);
  const shown = useRef<{ key: string | null | undefined; ratio: number } | null>(null);
  const key = mediaKey ?? posterUrl;
  const posterRatio = posterUrl
    ? (measured?.url === posterUrl ? measured.ratio : cache.get(posterUrl) ?? null)
    : null;
  // The upload-time size wins over a poster that agrees with it within 2%, so a
  // re-encoded thumbnail a few pixels off never nudges the frame after paint.
  const storedRatio = stored && Number.isFinite(stored) && stored > 0 ? stored : null;
  const poster = posterRatio && storedRatio && Math.abs(posterRatio / storedRatio - 1) < 0.02 ? storedRatio : posterRatio;
  // A size stored as shown is the clip's real shape. A poster can be a custom
  // cover of any shape (a wide still on a tall clip): letting it win turned the
  // frame wide when the poster landed and tall again once the clip loaded.
  const shownRatio = storedShown ? storedRatio : null;
  // A rendition a few pixels off the stored shape keeps the stored one, so the
  // frame does not shift by a pixel when the clip's metadata arrives.
  const played = intrinsic || (!shownRatio && mediaKey ? videoAspects.get(mediaKey) : null);
  const real = played && shownRatio && Math.abs(played / shownRatio - 1) < 0.02 ? shownRatio : played;
  const known = real || shownRatio || poster || storedRatio;
  const ratio = known || (shown.current && shown.current.key === key ? shown.current.ratio : null);
  shown.current = ratio ? { key, ratio } : null;

  useEffect(() => {
    // Nothing to learn from the poster when the real shape is already stored.
    if (!posterUrl || shownRatio || played) {
      return;
    }
    const cached = cache.get(posterUrl);
    if (cached !== undefined) {
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled || cache.get(posterUrl) !== undefined) return;
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) return;
      const ratio = w / h;
      cache.set(posterUrl, ratio);
      setMeasured({ url: posterUrl, ratio });
    };
    // No handler on error: an unmeasurable poster just leaves the default.
    // A small copy has the same shape: every card mounts long before it
    // scrolls in, and probing the full poster pulled each one in up front.
    img.src = cdnImage(posterUrl, { width: ASPECT_PROBE_WIDTH });

    return () => {
      cancelled = true;
    };
  }, [posterUrl, shownRatio, played]);

  if (ratio) return clampAspect(ratio, minRatio);
  return DEFAULT_ASPECT;
}
