/**
 * A recording saved on this device for a stage that is over: send it, keep it,
 * or let it go.
 *
 * The saved copy is the only copy of what this browser recorded until its own
 * upload goes through, and the upload clears it itself when it does. So a copy
 * that is still here means that upload never finished. A recording filed for
 * the stage in the meantime came from somewhere else (the host's phone, or
 * another browser) and says nothing about this copy: a three second scrap
 * filed from one device once cost a whole stage, because the device holding
 * the real recording took it as proof its own copy was stored and deleted it.
 *
 * Mirrors riftn-mobile libs/stage-recording-keep.ts.
 */
export type SavedRecordingStep = 'upload' | 'keep' | 'forget';

/**
 * How much bigger this device's audio has to be than what is filed before it
 * replaces it. A browser writes Opus at up to 64 kbps and the app writes AAC
 * at about 50 kbps, so two recordings of the same length are well inside a
 * factor of two of each other. Past it, this device plainly holds more of the
 * stage.
 */
export const CLEARLY_MORE_AUDIO = 2;

export function savedRecordingStep(input: {
  /** The stage exists and has ended. */
  ended: boolean;
  /** The account signed in here hosted it. */
  mine: boolean;
  /** The copy has been sitting here for days. */
  old: boolean;
  /** The stage already has a recording filed. */
  filed: boolean;
  /** Bytes of audio saved on this device. */
  savedBytes: number;
  /** The biggest file filed for the stage, or null when that could not be read. */
  storedBytes: number | null;
}): SavedRecordingStep {
  const wait: SavedRecordingStep = input.old ? 'forget' : 'keep';
  // Still on the air (the host may yet come back to it), or another account
  // in this browser hosted it: theirs to file when they are next signed in.
  if (!input.ended || !input.mine) return wait;
  if (!input.filed) return 'upload';
  if (input.storedBytes !== null && input.savedBytes > input.storedBytes * CLEARLY_MORE_AUDIO) return 'upload';
  return wait;
}

/** The biggest of a stage's stored files, from a bucket listing. */
export function largestStoredBytes(listed: { metadata?: { size?: number } | null }[]): number {
  let largest = 0;
  for (const object of listed) {
    const size = Number(object.metadata?.size ?? 0);
    if (Number.isFinite(size) && size > largest) largest = size;
  }
  return largest;
}
