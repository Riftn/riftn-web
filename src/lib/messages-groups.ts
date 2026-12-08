import { useSyncExternalStore } from 'react';

/**
 * The Groups switch at the top of Messages. On (the default) the list shows
 * group, channel and community chats with your direct messages. Off, the list
 * keeps only one-to-one chats and the groups stay under the Groups tab.
 * Saved per device under the same key the app uses.
 */

const KEY = 'riftn.messages.groups';

function read(): boolean {
  try { return window.localStorage.getItem(KEY) !== 'false'; }
  catch { return true; }
}

let shown = typeof window === 'undefined' ? true : read();
const listeners = new Set<() => void>();

export function setMessagesGroupsShown(next: boolean) {
  if (next === shown) return;
  shown = next;
  try {
    if (next) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, 'false');
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    shown = read();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useMessagesGroupsShown(): boolean {
  return useSyncExternalStore(subscribe, () => shown, () => true);
}
