/**
 * The phone menu's Favorites tab: the pages someone starred, in their own
 * order. Starts empty. Add from the Favorites tab's Edit (a + on every page)
 * or by holding any icon and dropping it on the Favorites tab. A page stays in
 * its own tab too.
 *
 * Saved per device and synced to the account under `menuFavorites` (the same
 * key and shape in riftn-mobile): an array of nav item ids.
 *
 * @module lib/menu-favorites
 */

import { useSyncExternalStore } from 'react';
import { liveNavId } from './nav-order';

export const MENU_FAVORITES_PREF_KEY = 'menuFavorites';
const STORAGE_KEY = 'dehub.menuFavorites';
const CHANGE_EVENT = 'menu-favorites-changed';
const EMPTY: readonly string[] = Object.freeze([]);
const MAX = 60;

export function sanitiseMenuFavorites(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return EMPTY;
  const out: string[] = [];
  for (const raw of value) {
    const id = typeof raw === 'string' ? liveNavId(raw) : raw;
    if (typeof id !== 'string' || !id || id.length > 80 || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX) break;
  }
  return out.length ? out : EMPTY;
}

let cache: { raw: string | null; ids: readonly string[] } | null = null;

export function readMenuFavorites(): readonly string[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch { raw = cache?.raw ?? null; }
  if (cache && cache.raw === raw) return cache.ids;
  let ids = EMPTY;
  if (raw) {
    try { ids = sanitiseMenuFavorites(JSON.parse(raw)); } catch { ids = EMPTY; }
  }
  cache = { raw, ids };
  return ids;
}

export function writeMenuFavorites(ids: readonly string[]): readonly string[] {
  const clean = sanitiseMenuFavorites(ids);
  const raw = clean.length ? JSON.stringify(clean) : null;
  try {
    if (raw) localStorage.setItem(STORAGE_KEY, raw);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode / quota: still applies until reload */
  }
  cache = { raw, ids: clean };
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  return clean;
}

/** Add (to the end) or remove one page. Returns the new list. */
export function toggleMenuFavorite(id: string, on?: boolean): readonly string[] {
  const ids = readMenuFavorites();
  const has = ids.includes(id);
  const want = on ?? !has;
  if (want === has) return ids;
  return writeMenuFavorites(want ? [...ids, id] : ids.filter((x) => x !== id));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useMenuFavorites(): readonly string[] {
  return useSyncExternalStore(subscribe, readMenuFavorites, () => EMPTY);
}
