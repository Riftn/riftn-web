import { useSyncExternalStore } from 'react';
import { promptSection } from './feature-prompt';

/**
 * Build board bookmarks: the request ids a reader saved, newest first. Kept on
 * this device (localStorage) so it works signed out too.
 */
const KEY = 'riftn.build.saved';
const EVENT = 'riftn-build-saved';
const EMPTY: string[] = [];

let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    cache = Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(ids: string[]) {
  cache = ids;
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    cache = null;
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function toggleSavedRequest(id: string) {
  const ids = read();
  write(ids.includes(id) ? ids.filter((saved) => saved !== id) : [id, ...ids]);
}

export function useSavedRequests(): string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function savedRequestsForSection<T extends { id: string; status: string }>(
  rows: T[],
  ids: string[],
  section: ReturnType<typeof promptSection>,
  matchesFilters: (row: T) => boolean,
  sortRows: (rows: T[]) => T[],
) {
  // A previous query can still contain a card we just unsaved.
  const saved = new Set(ids);
  return sortRows(rows.filter(row =>
    saved.has(row.id) && promptSection(row.status) === section && matchesFilters(row)
  ));
}
