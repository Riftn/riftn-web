import { useSyncExternalStore } from 'react';

/**
 * Christmas decorations (components/app/christmas/XmasDecor): a snowy Home,
 * a gift on Create, Santa hats on the bell and your avatar, and a bow with
 * string lights on the top pill and the bottom bar. The theme itself does not
 * change. Off by default; Settings > Appearance turns it on (saved per device).
 * The app keeps the same choice under the same key (hooks/useAppPrefs).
 *
 * It switches itself off after 6 January, local time: the switch and every
 * decoration go away with no setting change needed.
 */

const STORAGE_KEY = 'riftn.christmasDecor';

/** Last moment the decorations show: 6 January 2027, 23:59 local time. */
export const CHRISTMAS_DECOR_END = new Date(2027, 0, 6, 23, 59, 59, 999);

/** Before the end date, in the browser's own time zone. */
export function isChristmasDecorSeason(now: Date = new Date()): boolean {
  return now.getTime() <= CHRISTMAS_DECOR_END.getTime();
}

/** What the nav shows: switched on, and still in season. */
export function christmasDecorShown(enabled: boolean, now: Date = new Date()): boolean {
  return enabled && isChristmasDecorSeason(now);
}

function read(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

let current = typeof window === 'undefined' ? false : read();
const listeners = new Set<() => void>();

export function getChristmasDecor(): boolean {
  return current;
}

export function setChristmasDecor(on: boolean): void {
  if (on === current) return;
  current = on;
  try {
    if (on) window.localStorage.setItem(STORAGE_KEY, 'true');
    else window.localStorage.removeItem(STORAGE_KEY);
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

/** The saved switch, whatever the date (Settings shows it). */
export function useChristmasDecorSetting(): boolean {
  return useSyncExternalStore(subscribe, getChristmasDecor, () => false);
}

/** Whether to draw the decorations now. */
export function useChristmasDecor(): boolean {
  return christmasDecorShown(useChristmasDecorSetting());
}
