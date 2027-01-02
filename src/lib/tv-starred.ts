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

const EMPTY: string[] = [];
let cache: string[] | null = null;
let stored: string | null = null;

function read(): string[] {
  // Another tab can edit the shelf while there are no storage listeners.
  let raw: string | null;
  try {
    raw = localStorage.getItem(TV_STARRED_KEY);
  } catch {
    return cache ?? EMPTY;
  }
  if (cache && raw === stored) return cache;
  stored = raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    cache = Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string').slice(0, MAX_STARRED) : [];
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(ids: string[]): void {
  cache = ids.slice(0, MAX_STARRED);
  try {
    const raw = JSON.stringify(cache);
    localStorage.setItem(TV_STARRED_KEY, raw);
    stored = raw;
  } catch { /* private mode: stars last for this visit only */ }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

export function getStarredChannelIds(): string[] {
  return read();
}

/** Newest star first, so the channel just starred leads "Your channels". */
export function toggleChannelStar(id: string): boolean {
  const ids = read();
  const starred = ids.includes(id);
  write(starred ? ids.filter((x) => x !== id) : [id, ...ids]);
  return !starred;
}

function subscribe(onChange: () => void): () => void {
  read();
  const onStorage = (e: StorageEvent) => {
    if (e.key !== null && e.key !== TV_STARRED_KEY) return;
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
  return useSyncExternalStore(subscribe, () => cache ?? read(), () => EMPTY);
}
