/**
 * Long form media on wide screens (Settings → Appearance → Media).
 *
 * Desktop only. Covers videos and single photos. A video or photo that is narrower than the column used to leave empty
 * black or blank space beside it. Each choice fills that space:
 *
 * - ambient: the frame runs the full column width and the space beside the
 *   picture shows the playing video itself, blurred and dimmed.
 * - rails:   the picture on the left at its real shape with curved corners,
 *   and beside it, with no box, the title, description, Follow and the
 *   comments, the way the feed shows a tall video. Wide videos already fill the column and show as
 *   normal.
 *
 * Theatre was a choice for a day and was dropped; a stored 'theatre' is not a
 * valid mode any more, so it reads as the default.
 * - standard: the old look, the picture on its own.
 *
 * Phones and tablets never read this. Same small shape as lib/feed-video-shape.
 */
import { useSyncExternalStore } from 'react';

export type WideVideoMode = 'standard' | 'ambient' | 'rails';
export const WIDE_VIDEO_MODES: readonly WideVideoMode[] = ['standard', 'ambient', 'rails'];
/** Ambient for anyone who has not picked one in Settings. */
export const DEFAULT_WIDE_VIDEO_MODE: WideVideoMode = 'ambient';

/** Rails need room beside the picture: anything wider than this shows as normal. */
export const WIDE_RAILS_MAX_ASPECT = 1.25;

const STORAGE_KEY = 'dehub.wideVideoMode.v2';
/**
 * Picks made before 22 December 2026. Only Glass rails carries over: everyone
 * else starts on Ambient again, and a new pick in Settings is kept as usual.
 */
const OLD_STORAGE_KEY = 'dehub.wideVideoMode';
const CHANGE_EVENT = 'dehub:wide-video-mode';

export function isWideVideoMode(value: unknown): value is WideVideoMode {
  return typeof value === 'string' && (WIDE_VIDEO_MODES as readonly string[]).includes(value);
}

export function readWideVideoMode(): WideVideoMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isWideVideoMode(stored)) return stored;
    return localStorage.getItem(OLD_STORAGE_KEY) === 'rails' ? 'rails' : DEFAULT_WIDE_VIDEO_MODE;
  } catch {
    return DEFAULT_WIDE_VIDEO_MODE;
  }
}

export function writeWideVideoMode(mode: WideVideoMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useWideVideoMode(): WideVideoMode {
  return useSyncExternalStore(subscribe, readWideVideoMode, () => DEFAULT_WIDE_VIDEO_MODE);
}
