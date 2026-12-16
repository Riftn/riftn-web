import { useSyncExternalStore } from 'react';

/**
 * December intro (components/app/christmas): a short Riftn intro
 * on the first load of the day in December. On by default; Settings >
 * Appearance turns it off. Saved per device. The app keeps the same choice
 * under its own `christmasIntro` pref (libs/christmasIntro).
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

function dayKey(now: Date): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

/**
 * Whether to play the intro on this load, and if so marks today as played:
 * December, switched on, not played yet today on this device.
 */
export function claimChristmasIntro(now: Date = new Date()): boolean {
  if (!isDecember(now) || !current) return false;
  try {
    const today = dayKey(now);
    if (window.localStorage.getItem(SHOWN_KEY) === today) return false;
    window.localStorage.setItem(SHOWN_KEY, today);
    return true;
  } catch {
    // No storage, so no way to keep it to once a day: skip it.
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
