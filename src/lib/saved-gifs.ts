/**
 * Saved GIFs: "Save GIF" on a message or comment, and the Saved tab in the GIF
 * picker. Newest first.
 *
 * Kept on the device and synced to the account under `savedGifs` (the same key
 * and shape in riftn-mobile libs/savedGifs): an array of GIF addresses.
 *
 * @module lib/saved-gifs
 */

import { useSyncExternalStore } from 'react';

export const SAVED_GIFS_PREF_KEY = 'savedGifs';
export const SAVED_GIFS_MAX = 200;
const STORAGE_KEY = 'dehub.savedGifs';
const CHANGE_EVENT = 'saved-gifs-changed';
const EMPTY: readonly string[] = Object.freeze([]);

export function sanitiseSavedGifs(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return EMPTY;
  const urls = value.filter((url): url is string => typeof url === 'string' && url.length <= 500 && /^https:\/\/\S+$/i.test(url));
  const out = [...new Set(urls)].slice(0, SAVED_GIFS_MAX);
  return out.length ? out : EMPTY;
}

let cache: { raw: string | null; list: readonly string[] } | null = null;

export function readSavedGifs(): readonly string[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch { raw = cache?.raw ?? null; }
  if (cache && cache.raw === raw) return cache.list;
  let list = EMPTY;
  if (raw) {
    try { list = sanitiseSavedGifs(JSON.parse(raw)); } catch { list = EMPTY; }
  }
  cache = { raw, list };
  return list;
}

export function writeSavedGifs(value: unknown): readonly string[] {
  const list = sanitiseSavedGifs(value);
  const raw = list.length ? JSON.stringify(list) : null;
  try {
    if (raw) localStorage.setItem(STORAGE_KEY, raw);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode / quota: still applies until reload */
  }
  cache = { raw, list };
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  return list;
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useSavedGifs(): readonly string[] {
  return useSyncExternalStore(subscribe, readSavedGifs, () => EMPTY);
}
