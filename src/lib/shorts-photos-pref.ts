/**
 * Settings > "Photos with music in Shorts". On by default: photo posts that
 * carry a song are mixed into Shorts between videos. Off keeps Shorts to
 * videos only. Same key the app uses (hooks/useAppPrefs shortsPhotos).
 */
import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'dehub.shortsPhotos';
const EVENT = 'shorts-photos-changed';

export function readShortsPhotos(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'false';
  } catch {
    return true;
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

export function useShortsPhotos(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, readShortsPhotos, () => true);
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
