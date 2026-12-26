/**
 * Moving along a live's timeline, on the player's side
 * ====================================================
 * hls.js left alone makes a step back slow in three ways, measured on a
 * 10 Mbit/s line with a 0.26 s round trip (5 s from the press to the picture):
 *
 *  - Coming from WebRTC it opened at the live edge, and only then was sent
 *    back, so two moments were downloaded to show one.
 *  - A seek backwards let the piece of live video that was on its way finish
 *    first. Near the edge that piece is still being filmed: up to two seconds
 *    of waiting for a picture nobody asked for any more.
 *  - A piece was only shown once all of it was here (early-picture.ts), and a
 *    target in the middle of one has to wait for everything before it.
 */

import type Hls from 'hls.js';
import type { Events, LevelDetails } from 'hls.js';
import { showEarly } from './early-picture';
import { fetchPiecesAhead } from './pieces-ahead';
import { nativeLiveEdge } from './stall-watchdog';

/** Where "live" is for this element: hls.js's sync point, or the native seekable end. */
export function liveEdgeOf(video: HTMLVideoElement, hls: Hls | null | undefined): number | null {
  const sync = hls?.liveSyncPosition;
  if (typeof sync === 'number' && Number.isFinite(sync)) return sync;
  return nativeLiveEdge(video);
}

/**
 * The oldest moment that can still be played, i.e. the far left of the
 * timeline: the start of the server's playlist, or of what this player still
 * holds from before it if that reaches further back.
 */
export function seekStartOf(video: HTMLVideoElement, hls?: Hls | null): number {
  const ranges = video.seekable;
  let start = ranges && ranges.length ? ranges.start(0) : 0;
  const windowStart = hls?.latestLevelDetails?.fragmentStart;
  if (typeof windowStart === 'number' && Number.isFinite(windowStart)) {
    start = windowStart;
    const held = video.buffered;
    for (let i = 0; i < held.length; i++) {
      if (held.start(i) < start && held.end(i) >= start) start = held.start(i);
    }
  }
  return start;
}

/** Just inside a piece, clear of any rounding at its first sample. */
const INSIDE_PIECE_SEC = 0.05;

type Pieces = Pick<LevelDetails, 'fragments'>;

/**
 * The start of the piece of video that holds `time`, or `time` itself when no
 * piece does. The empty pieces a new broadcast opens with are stepped over:
 * there is nothing to show in them.
 */
export function pieceStartAt(details: Pieces | null | undefined, time: number): number {
  const pieces = details?.fragments ?? [];
  let start: number | null = null;
  for (const piece of pieces) {
    if (piece.gap) continue;
    if (piece.start > time && start != null) break;
    start = piece.start;
    if (piece.start + piece.duration > time) break;
  }
  return start == null ? time : start + INSIDE_PIECE_SEC;
}

function isBuffered(video: HTMLVideoElement, time: number): boolean {
  const held = video.buffered;
  for (let i = 0; i < held.length; i++) {
    if (held.start(i) <= time && held.end(i) > time + 0.25) return true;
  }
  return false;
}

/**
 * Go to `time` and answer with where the picture will stand. What this player
 * already holds plays at once; anything else starts downloading now, ahead of
 * whatever was on its way.
 */
export function seekLive(hls: Hls | null | undefined, video: HTMLVideoElement, time: number): number {
  if (isBuffered(video, time)) {
    video.currentTime = time;
    return time;
  }
  if (!hls) {
    video.currentTime = time;
    return time;
  }
  const at = pieceStartAt(hls.latestLevelDetails, time);
  hls.stopLoad();
  showEarly(hls, video);
  // Nothing on the element yet: hls.js puts it there itself once it has data.
  if (video.readyState < 1) {
    hls.startLoad(at);
    return at;
  }
  video.currentTime = at;
  hls.startLoad(at, true);
  return at;
}

/**
 * Put `video` on an hls.js instance that has not started yet, opening on the
 * moment `momentOf` names instead of on live. Asked once the playlist is in,
 * so a viewer who moved on in the meantime gets the newer place. Null opens
 * on live as usual.
 */
export function openLiveAt(
  hls: Hls,
  events: Pick<typeof Events, 'LEVEL_LOADED' | 'AUDIO_TRACK_LOADED'>,
  video: HTMLVideoElement,
  momentOf: () => number | null,
  onOpen: () => void,
): void {
  const open = () => {
    const time = momentOf();
    if (time != null) {
      const at = pieceStartAt(hls.latestLevelDetails, time);
      // hls.js asks for the header, then the picture, then the sound, each
      // after the one before is in. All of it is asked for at once here.
      const ahead = () => fetchPiecesAhead(hls, at);
      hls.once(events.AUDIO_TRACK_LOADED, ahead);
      ahead();
      showEarly(hls, video);
      hls.startLoad(at);
    }
    hls.attachMedia(video);
    onOpen();
  };
  if (hls.latestLevelDetails) open();
  else hls.once(events.LEVEL_LOADED, open);
}
