/**
 * A live opens on its newest keyframe
 * ===================================
 * A low-latency playlist lists the stream in 0.2 second parts. hls.js starts
 * the playhead half a second behind the newest one, but a decoder can only
 * begin at a keyframe, so it downloads from the last keyframe up to that
 * point, one part per request, before the first picture: twelve requests on
 * average on a broadcast with a keyframe every four seconds, forty at eight.
 * The audio starts at the playhead, so nothing can be shown until the video
 * has caught up with it.
 *
 * The keyframe part alone is a picture. `EXT-X-START` is the playlist's own
 * way to say where playback begins, and hls.js starts both the video and the
 * audio there, so the video playlist is handed over with that tag pointing at
 * the newest keyframe. The first part to arrive is on screen at once and the
 * stream plays on from it; `maxLiveSyncPlaybackRate` then closes the distance
 * to live a little faster than real time.
 */

import type Hls from 'hls.js';
import type { HlsConfig, Loader, LoaderCallbacks, LoaderConfiguration, PlaylistLoaderContext } from 'hls.js';
import { lightChoice, onWeakConnection } from './light-copy';

type HlsCtor = typeof Hls;

/** Inside the keyframe's part, clear of any rounding at its first sample. */
const INSIDE_PART_SEC = 0.02;

/**
 * How long reloads of the video playlist keep the tag. The audio track works
 * out its own start from the newest video playlist, again on every reload of
 * its own until its first piece is asked for, a moment after the video's.
 */
const START_WINDOW_MS = 5000;

/** How fast a viewer who opened behind the newest part is brought up to it. */
const CATCH_UP_RATE = 1.1;

export interface LiveStart {
  /** Seconds from the start of the playlist to the keyframe to open on. */
  keyframeAt: number;
  /** Number of the playlist's first segment. */
  mediaSequence: number;
  /** Length of each listed segment, oldest first. */
  segmentSeconds: number[];
}

const mediaSequenceOf = (playlist: string) => Number(/#EXT-X-MEDIA-SEQUENCE:(\d+)/.exec(playlist)?.[1] ?? 0);

/**
 * Where a low-latency media playlist's newest keyframe is, leaving out one
 * ahead of where the player would start anyway: the server's hold-back, or
 * `behindSec` when the player is told to sit further behind live than that.
 * Null when the playlist has no parts, is a delta update, already says where
 * to start, or lists no keyframe.
 */
export function readLiveStart(playlist: string, behindSec = 0): LiveStart | null {
  if (!playlist.includes('#EXT-X-PART:') || playlist.includes('#EXT-X-SKIP') || playlist.includes('#EXT-X-START')) return null;
  const holdBack = Math.max(Number(/PART-HOLD-BACK=([\d.]+)/.exec(playlist)?.[1] ?? 0) || 0, behindSec);
  const keyframes: number[] = [];
  const segmentStarts: number[] = [];
  const segmentSeconds: number[] = [];
  let gap = false;
  let segmentStart = 0;
  let intoSegment = 0;
  let seconds: number | null = null;
  for (const raw of playlist.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('#EXT-X-PART:')) {
      const partSeconds = Number(/DURATION=([\d.]+)/.exec(line)?.[1]);
      if (!Number.isFinite(partSeconds)) return null;
      if (line.includes('INDEPENDENT=YES')) keyframes.push(segmentStart + intoSegment);
      intoSegment += partSeconds;
    } else if (line === '#EXT-X-GAP') {
      gap = true;
    } else if (line.startsWith('#EXTINF:')) {
      seconds = Number.parseFloat(line.slice(8));
    } else if (line && !line.startsWith('#')) {
      if (seconds == null || !Number.isFinite(seconds)) return null;
      // A finished segment opens on a keyframe, listed as parts or not. A
      // placeholder the server opens a new stream with has no video at all.
      if (!gap) segmentStarts.push(segmentStart);
      segmentSeconds.push(seconds);
      segmentStart += seconds;
      intoSegment = 0;
      seconds = null;
      gap = false;
    }
  }
  const startsAt = segmentStart + intoSegment - holdBack;
  let newest: number | null = null;
  // A server that marks no part as a keyframe is left to hls.js.
  if (!keyframes.length) return null;
  for (const at of [...keyframes, ...segmentStarts]) if (at <= startsAt && (newest == null || at > newest)) newest = at;
  if (newest == null) return null;
  return { keyframeAt: newest + INSIDE_PART_SEC, mediaSequence: mediaSequenceOf(playlist), segmentSeconds };
}

/**
 * The same keyframe, measured from the start of a later copy of the playlist:
 * the server drops its oldest segment as each new one is finished. Null once
 * the keyframe is no longer in it.
 */
export function keyframeOffsetIn(start: LiveStart, playlist: string): number | null {
  const dropped = mediaSequenceOf(playlist) - start.mediaSequence;
  if (dropped < 0 || dropped > start.segmentSeconds.length) return null;
  let offset = start.keyframeAt;
  for (let i = 0; i < dropped; i++) offset -= start.segmentSeconds[i];
  return offset > 0 ? offset : null;
}

/**
 * Live rooms and their warm standbys share the same initial rendition.
 * Only low-latency playlists also need the keyframe adjustment.
 */
export function startOnKeyframe<T extends Partial<HlsConfig>>(HlsClass: HlsCtor, config: T): T {
  // startLevel selects the first rendition only. hls.js still adapts after it.
  if (config.startLevel === undefined && lightChoice() === 'auto' && onWeakConnection()) {
    config = { ...config, startLevel: 0 };
  }
  const Base = HlsClass.DefaultConfig?.loader as (new (config: HlsConfig) => Loader<PlaylistLoaderContext>) | undefined;
  if (!config.lowLatencyMode || !Base) return config;

  // One load of the source: a manifest, then the video playlist and its
  // reloads. `start` is the keyframe picked from the first of them.
  let start: LiveStart | null = null;
  let startedAt = 0;
  let settled = false;
  const mark = (context: PlaylistLoaderContext, text: string): string => {
    if (context.type === 'manifest') {
      start = null;
      settled = false;
      return text;
    }
    if (context.type !== 'level' || settled) return text;
    if (!start) {
      start = readLiveStart(text, config.liveSyncDuration ?? 0);
      startedAt = Date.now();
    }
    const inWindow = !!start && Date.now() - startedAt <= START_WINDOW_MS && !text.includes('#EXT-X-START');
    const offset = start && inWindow ? keyframeOffsetIn(start, text) : null;
    if (offset == null) {
      settled = true;
      return text;
    }
    return text.replace('#EXTM3U', `#EXTM3U\n#EXT-X-START:TIME-OFFSET=${offset.toFixed(5)}`);
  };

  class KeyframeStartLoader extends Base {
    load(context: PlaylistLoaderContext, loaderConfig: LoaderConfiguration, callbacks: LoaderCallbacks<PlaylistLoaderContext>) {
      super.load(context, loaderConfig, {
        ...callbacks,
        onSuccess: (response, stats, loaded, networkDetails) => {
          if (typeof response.data === 'string') {
            try {
              response.data = mark(loaded, response.data);
            } catch {
              /* The playlist plays as the server sent it. */
            }
          }
          callbacks.onSuccess(response, stats, loaded, networkDetails);
        },
      });
    }
  }

  return { maxLiveSyncPlaybackRate: CATCH_UP_RATE, ...config, pLoader: KeyframeStartLoader };
}
