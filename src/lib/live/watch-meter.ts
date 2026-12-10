/**
 * How much of a live a viewer watched, and how much of it was frozen
 * ==================================================================
 * The first picture is only half of how a live feels: a stream that starts
 * in a second and then stops to buffer every minute is still a bad one. One
 * meter per opened live adds up the time the picture was moving and the time
 * it sat buffering, and `live_watch` reports both when the viewer leaves.
 * Stall time over watch time is the rebuffer ratio the industry quotes.
 *
 * Paused, in the background, seeking and rewound are none of them a stall:
 * the caller reports those as `idle`.
 */

export interface WatchTotals {
  watch_ms: number;
  stall_ms: number;
  stalls: number;
}

/** A visit shorter than this says nothing about how the stream held up. */
export const MIN_WATCH_MS = 10_000;
/** A freeze longer than this is a broadcast that stopped, not buffering. */
export const MAX_STALL_MS = 30_000;

type State = 'idle' | 'playing' | 'stalled';

export function watchMeter() {
  let state: State = 'idle';
  let since = 0;
  let watch = 0;
  let stall = 0;
  let stalls = 0;

  const close = (now: number) => {
    const span = Math.max(0, now - since);
    if (state === 'playing') watch += span;
    else if (state === 'stalled') stall += Math.min(span, MAX_STALL_MS);
    since = now;
  };

  return {
    /** The picture is moving. */
    playing(now: number) {
      close(now);
      state = 'playing';
    },
    /** The picture stopped to buffer. Only counts once it has been moving. */
    stalled(now: number) {
      if (state !== 'playing') return;
      close(now);
      state = 'stalled';
      stalls += 1;
    },
    /** Paused, hidden, seeking: neither watching nor stalling. */
    idle(now: number) {
      close(now);
      state = 'idle';
    },
    /** The totals so far, or null when the visit was too short to report. */
    totals(now: number): WatchTotals | null {
      close(now);
      if (watch + stall < MIN_WATCH_MS) return null;
      return { watch_ms: Math.round(watch), stall_ms: Math.round(stall), stalls };
    },
  };
}

export type WatchMeter = ReturnType<typeof watchMeter>;
