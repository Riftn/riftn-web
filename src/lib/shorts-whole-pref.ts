/**
 * Settings > "Show the whole video in Shorts". Off by default: on phones an
 * upright clip fills the screen, which can cut its sides. On shows the full
 * picture. Same key the app uses (hooks/useAppPrefs shortsWhole).
 */
import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'dehub.shortsWhole';
const EVENT = 'shorts-whole-changed';

export function readShortsWhole(): boolean {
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

export function useShortsWhole(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, readShortsWhole, () => false);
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
