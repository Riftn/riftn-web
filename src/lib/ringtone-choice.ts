/**
 * Which ringtone this device plays for an incoming call. Kept on the device,
 * not on the account: a sound you add never leaves it.
 */
import { useSyncExternalStore } from 'react';
import { isRingtoneId, RING_SECONDS, type RingtoneId } from './ringtone-tones';

/** A ringtone made from your own file or a song on Riftn. */
export interface OwnRingtone {
  /** Changes with every new one, so an old clip is never mistaken for it. */
  id: string;
  title: string;
  start: number;
  length: number;
  fadeIn: boolean;
  vibrate: boolean;
  /** The song's link, used when the clip itself could not be kept. */
  url?: string;
  /** True once the ringing part is saved on this device. */
  saved: boolean;
}

export interface RingtoneState {
  pick: RingtoneId | 'own';
  own?: OwnRingtone;
}

const KEY = 'riftn.ringtone';
const DEFAULT: RingtoneState = { pick: 'riftn' };
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let state: RingtoneState = DEFAULT;

function parse(text: string | null): RingtoneState {
  if (!text) return DEFAULT;
  try {
    const value = JSON.parse(text) as Partial<RingtoneState>;
    const from = value.own;
    const own = from && typeof from.id === 'string' && typeof from.title === 'string' && (from.saved || from.url)
      ? {
        id: from.id, title: from.title, url: from.url, saved: !!from.saved,
        start: Math.max(0, Number(from.start) || 0),
        length: Math.min(RING_SECONDS, Math.max(1, Number(from.length) || RING_SECONDS)),
        fadeIn: !!from.fadeIn, vibrate: from.vibrate !== false,
      }
      : undefined;
    if (value.pick === 'own' && own) return { pick: 'own', own };
    return { pick: isRingtoneId(value.pick) ? value.pick : 'riftn', own };
  } catch {
    return DEFAULT;
  }
}

export function readRingtone(): RingtoneState {
  let text: string | null = null;
  try { text = localStorage.getItem(KEY); } catch { /* storage is off: the usual ring */ }
  // Same object until the saved text changes, as useSyncExternalStore needs.
  if (text !== raw) { raw = text; state = parse(text); }
  return state;
}

export function saveRingtone(next: RingtoneState): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return false; }
  listeners.forEach(listener => listener());
  return true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => { listeners.delete(listener); window.removeEventListener('storage', listener); };
}

export const useRingtone = (): RingtoneState => useSyncExternalStore(subscribe, readRingtone, () => DEFAULT);
