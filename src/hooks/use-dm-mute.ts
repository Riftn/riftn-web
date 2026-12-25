import { useSyncExternalStore } from 'react';

const KEY = 'dehub_dm_dnd';
const CHANGE = 'riftn:dm-mute';

export function isDmMuted() {
  try { return localStorage.getItem(KEY) === 'true'; } catch { return false; }
}

export function setDmMuted(enabled: boolean) {
  try {
    localStorage.setItem(KEY, String(enabled));
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGE, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGE, listener);
  };
}

export function useDmMute() {
  return useSyncExternalStore(subscribe, isDmMuted, () => false);
}
