/**
 * "Your channels": the Live TV channels this browser has starred.
 *
 * Kept on the device, under the same key the TV-browser screen
 * (public/tv-lite/screen.html) reads, so a channel starred on either page
 * shows up on the other. Nothing here is account data, so there is nothing to
 * sync or secure: a cleared browser simply starts with no stars.
 */
import { useSyncExternalStore } from 'react';

export const TV_STARRED_KEY = 'riftn.tv.starred';
const MAX_STARRED = 60;
const CHANGED_EVENT = 'riftn:tv-starred-changed';

let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(TV_STARRED_KEY) || '[]');
    cache = Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_STARRED) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(ids: string[]): void {
  cache = ids.slice(0, MAX_STARRED);
  try {
    localStorage.setItem(TV_STARRED_KEY, JSON.stringify(cache));
  } catch { /* private mode: stars last for this visit only */ }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

export function getStarredChannelIds(): string[] {
  return read();
}

export function isChannelStarred(id: string): boolean {
  return read().includes(id);
}

/** Newest star first, so the channel just starred leads "Your channels". */
export function toggleChannelStar(id: string): boolean {
  const ids = read();
  const starred = ids.includes(id);
  write(starred ? ids.filter((x) => x !== id) : [id, ...ids]);
  return !starred;
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== TV_STARRED_KEY) return;
    cache = null;
    onChange();
  };
  window.addEventListener(CHANGED_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGED_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useStarredChannelIds(): string[] {
  return useSyncExternalStore(subscribe, read, () => []);
}
