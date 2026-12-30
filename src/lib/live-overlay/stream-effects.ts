/** A viewer's own switch for effects and entrances over the streams they watch. */
import { useSyncExternalStore } from 'react';

const KEY = 'riftn:stream-effects';
const heard = new Set<() => void>();
let on: boolean | null = null;

export function streamEffectsOn(): boolean {
  if (on === null) {
    try {
      on = localStorage.getItem(KEY) !== 'off';
    } catch {
      on = true;
    }
  }
  return on;
}

export function setStreamEffects(next: boolean) {
  on = next;
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off');
  } catch {
    // Private windows: it holds until the page is closed.
  }
  heard.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};

export const useStreamEffects = () => useSyncExternalStore(subscribe, streamEffectsOn, () => true);
