/**
 * Notices a share that goes quiet because the creator moved.
 * ==========================================================
 * Shared sound can stop reaching the mixer when the creator leaves the shared
 * tab, or comes back to Riftn, while the track itself still reads as live.
 * Nothing errors, so viewers just stop hearing the music. A pause between
 * songs looks the same from here, so only silence that starts around a change
 * of tab or window counts, and it is reported once until sound returns.
 */
const HEARD = 0.002;
/** Sound has to have been running, not a single click. */
const HEARD_TICKS = 3;
const SILENT_MS = 3000;
/** How far the silence may start from the move and still belong to it. */
const MOVE_WINDOW_MS = 4000;

export interface ShareSoundWatch {
  /** The creator changed tab or window. */
  moved: (now: number) => void;
  /** Call about once a second. True when the share has just gone quiet after a move. */
  tick: (level: number, now: number) => boolean;
}

export function createShareSoundWatch(): ShareSoundWatch {
  let movedAt = Number.NEGATIVE_INFINITY;
  let heardAt = 0;
  let heardTicks = 0;
  return {
    moved: (now) => { movedAt = now; },
    tick: (level, now) => {
      if (level > HEARD) {
        heardAt = now;
        heardTicks += 1;
        return false;
      }
      if (heardTicks < HEARD_TICKS || now - heardAt < SILENT_MS) return false;
      heardTicks = 0;
      return Math.abs(movedAt - heardAt) <= MOVE_WINDOW_MS;
    },
  };
}
