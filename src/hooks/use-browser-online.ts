import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

const read = () => typeof navigator === 'undefined' || navigator.onLine !== false;

/** Whether the browser says it has a network right now. */
export function useBrowserOnline() {
  return useSyncExternalStore(subscribe, read, () => true);
}
