/**
 * Show a piece of video while it is still downloading
 * ===================================================
 * A live's pieces are as long as its keyframes are apart, two seconds and
 * more, and hls.js shows none of one until all of it is here: a second and a
 * half at 10 Mbit/s, three at 5. But each is made of half-second parts that
 * play by themselves, so after a jump they are put on the player as they land
 * and the picture is up after the first. hls.js still adds the whole piece
 * when it is done, over the same frames.
 *
 * (hls.js has a `progressive` setting for this. On these streams it places
 * every part of a piece on top of the first one.)
 */

import type Hls from 'hls.js';
import type { BufferAppendedData, ChunkMetadata, Events, Fragment, HlsChunkPerformanceTiming } from 'hls.js';

/** This much in hand and the ordinary way of loading keeps up by itself. */
const ENOUGH_AHEAD_SEC = 3;

interface Track {
  /** The run of video the player's clock is set for: an encoder that restarts begins another. */
  run?: number;
  add: (piece: Fragment, part: Uint8Array) => void;
}

const tracks = new WeakMap<Hls, Track>();
let feeding: { hls: Hls; video: HTMLVideoElement } | null = null;

const untimed = (): HlsChunkPerformanceTiming => ({ start: 0, executeStart: 0, executeEnd: 0, end: 0 });

/** Learn how to add video to this player. Call as it is made. */
export function watchTracks(hls: Hls, events: typeof Events): void {
  const track: Track = {
    // Through hls.js's own line for the buffer, so the two never add at once.
    add: (piece, part) => {
      const chunkMeta: ChunkMetadata = {
        level: piece.level, sn: piece.sn as number, id: 0, part: -1, size: part.length, partial: true,
        transmuxing: untimed(),
        buffering: { audio: untimed(), video: untimed(), audiovideo: untimed() },
      };
      hls.trigger(events.BUFFER_APPENDING, {
        type: 'video', parent: piece.type, frag: piece, part: null, chunkMeta, data: part as Uint8Array<ArrayBuffer>,
      });
    },
  };
  tracks.set(hls, track);
  hls.on(events.BUFFER_RESET, () => { track.run = undefined; });
  hls.on(events.MEDIA_DETACHED, () => { track.run = undefined; });
  hls.on(events.BUFFER_APPENDED, (_, data: BufferAppendedData) => {
    if (data.type === 'video') track.run = data.frag.cc;
  });
  hls.on(events.DESTROYING, () => { if (feeding?.hls === hls) feeding = null; });
}

/** The viewer has just jumped: from here, show pieces as they come in. */
export function showEarly(hls: Hls, video: HTMLVideoElement): void {
  feeding = { hls, video };
}

function aheadOf(video: HTMLVideoElement): number {
  const { buffered, currentTime } = video;
  for (let i = 0; i < buffered.length; i++) {
    if (buffered.start(i) <= currentTime + 0.1 && buffered.end(i) > currentTime) return buffered.end(i) - currentTime;
  }
  return 0;
}

/** Is this a piece of picture the viewer is waiting for? */
export function wantsEarly(piece: Fragment): boolean {
  if (!feeding || piece.type !== 'main' || typeof piece.sn !== 'number') return false;
  if (tracks.get(feeding.hls)?.run !== piece.cc) return false;
  if (!feeding.hls.latestLevelDetails?.fragments.some((known) => known.sn === piece.sn && known.url === piece.url)) return false;
  if (aheadOf(feeding.video) > ENOUGH_AHEAD_SEC) {
    feeding = null;
    return false;
  }
  return true;
}

/** The parts in `bytes` that are complete, from `from` on, and where the rest starts. */
export function completeParts(bytes: Uint8Array, from: number): { parts: Uint8Array[]; next: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];
  let next = from;
  let start = -1;
  // An mp4 is boxes, each opening with its size and its name. A part is a
  // `moof` (what is in it) with its `mdat` (the picture itself).
  for (let at = from; at + 8 <= bytes.length;) {
    const size = view.getUint32(at);
    if (size < 8 || at + size > bytes.length) break;
    const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (name === 'moof') start = at;
    at += size;
    if (name === 'mdat' && start >= 0) {
      parts.push(bytes.slice(start, at));
      next = at;
      start = -1;
    }
  }
  return { parts, next };
}

/** Takes a piece's bytes so far and puts each finished part on the player. */
export function feedEarly(piece: Fragment): ((bytes: Uint8Array) => void) | undefined {
  const jump = feeding;
  const track = jump && tracks.get(jump.hls);
  if (!track) return undefined;
  let read = 0;
  return (bytes) => {
    if (feeding !== jump || track.run !== piece.cc) return;
    const { parts, next } = completeParts(bytes, read);
    read = next;
    for (const part of parts) track.add(piece, part);
  };
}
