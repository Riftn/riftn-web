/**
 * Pieces of a live, fetched by us instead of by hls.js
 * ====================================================
 * hls.js asks for a piece when it needs one and shows nothing until all of it
 * is here. Two moments want better than that:
 *
 *  - A mouse resting on the timeline is about to press it, so the piece under
 *    it starts downloading before the click.
 *  - After a jump, a piece can be shown while it is still coming in (see
 *    early-picture.ts), which needs the bytes as they arrive.
 *
 * hls.js is then handed the same download, so nothing is fetched twice. One
 * spot at a time: moving on drops the last one.
 */

import type Hls from 'hls.js';
import type { FragmentLoaderContext, HlsConfig, Loader, LoaderCallbacks, LoaderConfiguration } from 'hls.js';
import { feedEarly, wantsEarly } from './early-picture';

/** Enough for the sound, the picture and the header of both, for two spots. */
const KEEP = 8;

interface Piece {
  data: Promise<ArrayBuffer>;
  cancel: () => void;
  /** hls.js has asked for it: it is no longer ours to drop. */
  claimed: boolean;
  arrived: boolean;
}

const pieces = new Map<string, Piece>();

/** Read a response to its end, reporting what is here so far. */
async function readAll(response: Response, onBytes?: (bytes: Uint8Array) => void): Promise<ArrayBuffer> {
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (!onBytes || !response.body) return response.arrayBuffer();
  const reader = response.body.getReader();
  let bytes = new Uint8Array(Number(response.headers.get('content-length')) || 1 << 20);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return bytes.slice(0, length).buffer;
    if (length + value.length > bytes.length) {
      const larger = new Uint8Array(Math.max(bytes.length * 2, length + value.length));
      larger.set(bytes.subarray(0, length));
      bytes = larger;
    }
    bytes.set(value, length);
    length += value.length;
    onBytes(bytes.subarray(0, length));
  }
}

function fetchPiece(url: string, onBytes?: (bytes: Uint8Array) => void): Piece {
  const known = pieces.get(url);
  if (known) return known;
  const controller = new AbortController();
  const piece: Piece = {
    claimed: false,
    arrived: false,
    cancel: () => controller.abort(),
    data: fetch(url, { signal: controller.signal }).then((response) => readAll(response, onBytes)).then((data) => {
      piece.arrived = true;
      return data;
    }),
  };
  piece.data.catch(() => {
    if (pieces.get(url) === piece) pieces.delete(url);
  });
  pieces.set(url, piece);
  for (const oldest of pieces.keys()) {
    if (pieces.size <= KEEP) break;
    dropPiece(oldest);
  }
  return piece;
}

function dropPiece(url: string): void {
  const piece = pieces.get(url);
  if (!piece) return;
  pieces.delete(url);
  if (!piece.claimed) piece.cancel();
}

/** Forget everything fetched ahead: the player has moved on or closed. */
export function dropPiecesAhead(): void {
  for (const url of [...pieces.keys()]) dropPiece(url);
}

/**
 * Fetch what the player needs to show `time`: that piece of picture and sound,
 * and the header each opens with. `time` left out fetches the headers alone.
 */
export function fetchPiecesAhead(hls: Hls, time?: number): void {
  const wanted: string[] = [];
  const tracks = [hls.latestLevelDetails, hls.audioTracks[Math.max(0, hls.audioTrack)]?.details];
  for (const details of tracks) {
    if (!details) continue;
    const at = time ?? details.edge;
    const piece = details.fragments.find((p) => !p.gap && p.start <= at && p.start + p.duration > at)
      ?? details.fragments.at(-1);
    if (piece?.initSegment?.url) wanted.push(piece.initSegment.url);
    if (time != null && piece?.url) wanted.push(piece.url);
  }
  // Only one spot is ever on its way.
  for (const [url, piece] of [...pieces]) if (!wanted.includes(url) && !piece.arrived) dropPiece(url);
  wanted.forEach((url) => fetchPiece(url));
}

/** hls.js settings with a loader that takes a piece from here when it is here. */
export function withPiecesAhead<T extends Partial<HlsConfig>>(HlsClass: typeof Hls, config: T): T {
  const Base = HlsClass.DefaultConfig?.loader as (new (config: HlsConfig) => Loader<FragmentLoaderContext>) | undefined;
  if (!Base) return config;

  class PieceLoader extends Base {
    private stopped = false;
    private piece: Piece | undefined;

    load(context: FragmentLoaderContext, loaderConfig: LoaderConfiguration, callbacks: LoaderCallbacks<FragmentLoaderContext>) {
      const { url, frag } = context;
      const whole = !context.rangeEnd && !context.part;
      const piece = !whole ? undefined
        : pieces.get(url) ?? (wantsEarly(frag) ? fetchPiece(url, feedEarly(frag)) : undefined);
      if (!piece) {
        super.load(context, loaderConfig, callbacks);
        return;
      }
      piece.claimed = true;
      this.piece = piece;
      this.context = context;
      this.stats.loading.start = performance.now();
      piece.data.then((data) => {
        if (this.stopped) return;
        const { stats } = this;
        stats.loading.first = stats.loading.end = performance.now();
        stats.loaded = stats.total = data.byteLength;
        // hls.js gives the buffer to its worker, which empties it here.
        callbacks.onSuccess({ url, data: data.slice(0), code: 200 }, stats, context, null);
      }, () => {
        if (!this.stopped) super.load(context, loaderConfig, callbacks);
      });
    }

    private leave() {
      this.stopped = true;
      if (this.piece && !this.piece.arrived) this.piece.cancel();
    }

    abort() {
      this.leave();
      super.abort();
    }

    destroy() {
      this.leave();
      super.destroy();
    }
  }

  return { ...config, fLoader: PieceLoader as unknown as HlsConfig['fLoader'] };
}
