import { useSyncExternalStore } from 'react';

/**
 * December intro (components/app/christmas): a short Riftn intro that plays
 * once per person each December. On by default; Settings > Appearance turns
 * it off (saved per device). The app keeps the same choice under its own
 * `christmasIntro` pref (libs/christmasIntro).
 *
 * "Seen" is kept twice: on this device (`riftn.xmasIntroSeen`, set the moment
 * it starts) and on the account (`customs.xmasIntroSeen`, the year), so a
 * signed-in person does not get it again on a new device. Both hold the
 * year, so next December plays it once more.
 */

const STORAGE_KEY = 'riftn.christmasIntro';
const SHOWN_KEY = 'riftn.christmasIntro.lastShown';

/** December, in the browser's own time zone. */
export function isDecember(now: Date = new Date()): boolean {
  return now.getMonth() === 11;
}

/** The home logo follows the local date, even when the intro is off. */
export function isChristmasDay(now: Date = new Date()): boolean {
  return isDecember(now) && now.getDate() === 25;
}

function read(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

let current = typeof window === 'undefined' ? true : read();
const listeners = new Set<() => void>();

export function getChristmasIntro(): boolean {
  return current;
}

export function setChristmasIntro(on: boolean): void {
  if (on === current) return;
  current = on;
  try {
    if (on) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, 'false');
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    current = read();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useChristmasIntro(): boolean {
  return useSyncExternalStore(subscribe, getChristmasIntro, () => true);
}

const SEEN_KEY = 'riftn.xmasIntroSeen';
/** The per-day marker this replaced: a play this December still counts. */
const OLD_SHOWN_KEY = 'riftn.christmasIntro.lastShown';
/** The account flag in `customs`, shared with the app. */
export const CHRISTMAS_INTRO_SEEN_FIELD = 'xmasIntroSeen';

/** The season a "seen" mark belongs to: the local year. */
export function christmasSeason(now: Date = new Date()): string {
  return String(now.getFullYear());
}

export function christmasIntroSeenOnAccount(
  customs: Record<string, unknown> | null | undefined,
  now: Date = new Date(),
): boolean {
  const v = customs?.[CHRISTMAS_INTRO_SEEN_FIELD];
  return v != null && String(v) === christmasSeason(now);
}

/** Played (or marked played) on this device this season. */
export function christmasIntroSeenHere(now: Date = new Date()): boolean {
  try {
    if (window.localStorage.getItem(SEEN_KEY) === christmasSeason(now)) return true;
    const old = window.localStorage.getItem(OLD_SHOWN_KEY);
    return !!old && old.startsWith(`${christmasSeason(now)}-12-`);
  } catch {
    return false;
  }
}

export function markChristmasIntroSeen(now: Date = new Date()): void {
  try {
    window.localStorage.setItem(SEEN_KEY, christmasSeason(now));
  } catch {
    // Storage blocked: the account flag (when signed in) still holds it.
  }
}

/** The account flag as a customs entry, for a profile save. */
export function christmasIntroSeenCustoms(now: Date = new Date()): Record<string, string> {
  return { [CHRISTMAS_INTRO_SEEN_FIELD]: christmasSeason(now) };
}

const VISITED_KEY = 'riftn.xmasIntroVisited';

/**
 * A signed-out person's very first load goes straight to the page: a full
 * screen scene there covers what they came to see for five seconds. This load
 * is only noted, and the intro plays the next time they open Riftn.
 */
export function holdChristmasIntroForNewVisitor(now: Date = new Date()): boolean {
  if (!isDecember(now)) return false;
  try {
    if (window.localStorage.getItem('dehub_wallet')) return false;
    if (window.localStorage.getItem(VISITED_KEY) === christmasSeason(now)) return false;
    window.localStorage.setItem(VISITED_KEY, christmasSeason(now));
  } catch {
    // Storage blocked: claiming would skip it too.
  }
  return true;
}

/**
 * Whether to play the intro on this load, and if so marks it seen right away
 * (closing it mid-way still counts): December, switched on, not seen yet this
 * season on this device or, when known, on the account.
 */
export function claimChristmasIntro(
  now: Date = new Date(),
  accountCustoms?: Record<string, unknown> | null,
): boolean {
  if (!isDecember(now) || !current) return false;
  if (christmasIntroSeenOnAccount(accountCustoms, now)) {
    markChristmasIntroSeen(now);
    return false;
  }
  if (christmasIntroSeenHere(now)) return false;
  try {
    window.localStorage.setItem(SEEN_KEY, christmasSeason(now));
    return window.localStorage.getItem(SEEN_KEY) === christmasSeason(now);
  } catch {
    // No storage, so no way to keep it to once: skip it.
    return false;
  }
}

/** Use the local calendar, including on devices either side of UTC midnight. */
export function christmasIntroPlan(now: Date) {
  const day = now.getDate();
  return {
    scene: day === 24 ? 'midnight-flyby' : 'golden-spiral',
    countdown: day <= 24,
  } as const;
}
