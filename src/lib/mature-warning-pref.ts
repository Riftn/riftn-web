/**
 * Settings > "Warn me before mature posts". For people who turned on Show
 * Mature Content but still want the cover until they tap. Off by default.
 * Same key the app uses (hooks/useAppPrefs matureWarning).
 */
import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'dehub.matureWarning';
const EVENT = 'mature-warning-changed';

export function readMatureWarning(): boolean {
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

export function useMatureWarning(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, readMatureWarning, () => false);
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
