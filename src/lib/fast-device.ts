/**
 * Whether this is a computer with room to spare for motion that is only for show.
 *
 * It has to say so up front (a mouse, enough cores and memory, no wish for less
 * motion or less data), and then keep proving it: while such motion plays the
 * frames are watched, and if they keep arriving late it is switched off for the
 * rest of the visit.
 */
import { useSyncExternalStore } from 'react';

type Nav = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

const CORES = 8;
const MEMORY_GB = 8;
/** A gap this long is under about 36 frames a second. */
const LATE_GAP_MS = 28;
/** About a second of late frames before giving up. */
const LATE_LIMIT = 40;
const FELL_KEY = 'riftn.calmMotion';

const listeners = new Set<() => void>();
let fell = false;
try { fell = sessionStorage.getItem(FELL_KEY) === '1'; } catch { /* private mode */ }

function roomToSpare(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || typeof window.matchMedia !== 'function') return false;
  const nav = navigator as Nav;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (nav.connection?.saveData) return false;
  if ((nav.hardwareConcurrency || 0) < CORES) return false;
  // Only some browsers say how much memory there is.
  return nav.deviceMemory === undefined || nav.deviceMemory >= MEMORY_GB;
}

export const fastDevice = () => !fell && roomToSpare();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const calm = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  calm?.addEventListener?.('change', listener);
  return () => { listeners.delete(listener); calm?.removeEventListener?.('change', listener); };
}

/** True on a fast computer, until it shows it cannot keep up. */
export const useFastDevice = () => useSyncExternalStore(subscribe, fastDevice, () => false);

let watchers = 0;
let frame = 0;
let last = 0;
let late = 0;

function tick(now: number) {
  const gap = now - last;
  last = now;
  // A gap of seconds is a tab coming back, not a slow computer.
  late = !document.hidden && gap > LATE_GAP_MS && gap < 1000 ? late + 1 : Math.max(0, late - 2);
  if (late >= LATE_LIMIT) {
    fell = true;
    try { sessionStorage.setItem(FELL_KEY, '1'); } catch { /* private mode */ }
    listeners.forEach((listener) => listener());
    return;
  }
  frame = requestAnimationFrame(tick);
}

/** Watch the frames while show motion plays. Returns how to stop watching. */
export function watchFrames(): () => void {
  watchers += 1;
  if (watchers === 1 && !fell) { last = performance.now(); late = 0; frame = requestAnimationFrame(tick); }
  return () => { watchers -= 1; if (!watchers) cancelAnimationFrame(frame); };
}

/** For tests: forget what this visit learned. */
export function forgetFastDevice() {
  fell = false; late = 0; watchers = 0; cancelAnimationFrame(frame);
  try { sessionStorage.removeItem(FELL_KEY); } catch { /* private mode */ }
}
