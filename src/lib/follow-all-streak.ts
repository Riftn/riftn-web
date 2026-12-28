/**
 * Notices someone following people one after another (follow suggestions,
 * lists, profiles), so the app can offer to follow a whole group in one go.
 *
 * Ten follows in a row, each within ten minutes of the last, raise the offer
 * once per open. An unfollow resets the run. "Not now" snoozes the offer for a
 * week on this device; finishing a bulk follow snoozes it for a day. The
 * "Follow all" button on the suggestions opens it any time, snooze or not.
 */

export const FOLLOW_ALL_RUN = 10;
const RUN_WINDOW_MS = 10 * 60 * 1000;
export const NOT_NOW_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
export const DONE_SNOOZE_MS = 24 * 60 * 60 * 1000;
const SNOOZE_KEY = 'dehub.followAllOffer.snoozedUntil';

let run = 0;
let lastAt = 0;
let offeredThisOpen = false;
const listeners = new Set<(manual: boolean) => void>();

export function subscribeFollowAllOffer(cb: (manual: boolean) => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

function snoozedUntil(): number {
  try { return Number(localStorage.getItem(SNOOZE_KEY)) || 0; } catch { return 0; }
}

export function snoozeFollowAllOffer(ms: number) {
  try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + ms)); } catch { /* private mode */ }
}

/** Called after every single follow that went through. */
export function noteFollow(now = Date.now()) {
  run = now - lastAt > RUN_WINDOW_MS ? 1 : run + 1;
  lastAt = now;
  if (run < FOLLOW_ALL_RUN || offeredThisOpen || snoozedUntil() > now) return;
  offeredThisOpen = true;
  run = 0;
  listeners.forEach(cb => cb(false));
}

/** An unfollow breaks the run. */
export function breakFollowRun() {
  run = 0;
}

/** The "Follow all" button: always opens. */
export function openFollowAllOffer() {
  listeners.forEach(cb => cb(true));
}

/** Tests only. */
export function resetFollowAllStreak() {
  run = 0; lastAt = 0; offeredThisOpen = false;
}
