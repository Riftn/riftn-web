/**
 * Settings > Messages > "Time and ticks on every message". Off by default: a
 * run of messages shows them on its last one, and where the reader got to.
 * Same key the app uses (hooks/useAppPrefs everyTick).
 */
import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'dehub.chatEveryTick';
const EVENT = 'chat-every-tick-changed';

export function readEveryTick(): boolean {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useEveryTick(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, readEveryTick, () => false);
  const set = useCallback((value: boolean) => {
    try {
      localStorage.setItem(KEY, String(value));
    } catch {
      // Storage blocked: nothing to remember.
    }
    window.dispatchEvent(new CustomEvent(EVENT));
  }, []);
  return [on, set];
}
