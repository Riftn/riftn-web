/**
 * Favourite radio stations: the heart on every station and the Favourites row
 * at the top of Radio. Newest first.
 *
 * Saved per device and synced to the account under `radioFavorites` (the same
 * key and shape in riftn-mobile libs/radioFavorites): an array of trimmed
 * stations, so the row can draw and play them without asking the directory
 * again.
 *
 * @module lib/radio-favorites
 */

import { useSyncExternalStore } from 'react';
import type { RadioStation } from '@/lib/api/radio-browser';

export const RADIO_FAVORITES_PREF_KEY = 'radioFavorites';
const STORAGE_KEY = 'dehub.radioFavorites';
/** The old hero heart kept ids only; folded into favourites once. */
const LEGACY_LIKED_KEY = 'dehub.likedStations';
const CHANGE_EVENT = 'radio-favorites-changed';
const EMPTY: readonly RadioStation[] = Object.freeze([]);
export const RADIO_FAVORITES_MAX = 50;

const str = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Only what the row and the player need; the rest of a station is dropped. */
export function trimStation(station: RadioStation): RadioStation {
  return {
    stationuuid: str(station.stationuuid, 64),
    name: str(station.name, 120),
    url: str(station.url, 500),
    url_resolved: str(station.url_resolved, 500),
    favicon: str(station.favicon, 500),
    country: '',
    countrycode: str(station.countrycode, 4),
    state: '',
    language: '',
    tags: str(station.tags, 160),
    bitrate: Number(station.bitrate) || 0,
    votes: 0,
    clickcount: 0,
    clicktrend: 0,
    codec: str(station.codec, 16),
  };
}

export function sanitiseRadioFavorites(value: unknown): readonly RadioStation[] {
  if (!Array.isArray(value)) return EMPTY;
  const out: RadioStation[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const station = trimStation(item as RadioStation);
    if (!station.stationuuid || seen.has(station.stationuuid)) continue;
    if (!station.url_resolved && !station.url) continue;
    seen.add(station.stationuuid);
    out.push(station);
    if (out.length >= RADIO_FAVORITES_MAX) break;
  }
  return out.length ? out : EMPTY;
}

let cache: { raw: string | null; list: readonly RadioStation[] } | null = null;

export function readRadioFavorites(): readonly RadioStation[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch { raw = cache?.raw ?? null; }
  if (cache && cache.raw === raw) return cache.list;
  let list = EMPTY;
  if (raw) {
    try { list = sanitiseRadioFavorites(JSON.parse(raw)); } catch { list = EMPTY; }
  }
  cache = { raw, list };
  return list;
}

export function writeRadioFavorites(list: readonly RadioStation[]): readonly RadioStation[] {
  const clean = sanitiseRadioFavorites(list);
  const raw = clean.length ? JSON.stringify(clean) : null;
  try {
    if (raw) localStorage.setItem(STORAGE_KEY, raw);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode / quota: still applies until reload */
  }
  cache = { raw, list: clean };
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  return clean;
}

export function isRadioFavorite(stationuuid: string): boolean {
  return readRadioFavorites().some((s) => s.stationuuid === stationuuid);
}

/** Add (to the front) or take off one station. Returns the new list. */
export function toggleRadioFavorite(station: RadioStation, on?: boolean): readonly RadioStation[] {
  const list = readRadioFavorites();
  const has = list.some((s) => s.stationuuid === station.stationuuid);
  const want = on ?? !has;
  if (want === has) return list;
  return writeRadioFavorites(
    want ? [trimStation(station), ...list] : list.filter((s) => s.stationuuid !== station.stationuuid),
  );
}

// A partial lookup or a full store must not discard the only copy of a heart.
function retirePersistedStations(ids: string[]): void {
  const saved = sanitiseRadioFavorites(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'));
  const persisted = new Set(saved.map(s => s.stationuuid));
  const latest: unknown = JSON.parse(localStorage.getItem(LEGACY_LIKED_KEY) || '[]');
  if (!Array.isArray(latest)) return;
  const attempted = new Set(ids);
  const pending = latest.filter(id => !attempted.has(id) || !persisted.has(id));
  if (pending.length === latest.length) return;
  if (pending.length) localStorage.setItem(LEGACY_LIKED_KEY, JSON.stringify(pending));
  else localStorage.removeItem(LEGACY_LIKED_KEY);
}

let migrating = false;

/**
 * Hearts tapped on the old System hero were saved as bare ids. Look them up
 * once and add them, so nobody loses a station they already liked.
 */
export async function migrateLegacyLikedStations(): Promise<readonly RadioStation[] | null> {
  if (migrating) return null;

  let ids: string[] = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LEGACY_LIKED_KEY) || '[]');
    if (Array.isArray(parsed)) ids = parsed.filter((id): id is string => typeof id === 'string' && !!id);
  } catch { /* nothing to move */ }
  if (!ids.length) return null;
  const have = new Set(readRadioFavorites().map((s) => s.stationuuid));
  const missing = [...new Set(ids.filter(id => !have.has(id)))].slice(0, RADIO_FAVORITES_MAX);
  migrating = true;
  try {
    // Loaded here, not at the top: this file rides the boot path via the prefs sync.
    const { getStationsByUuid } = await import('@/lib/api/radio-browser');
    const found = missing.length && have.size < RADIO_FAVORITES_MAX
      ? (await getStationsByUuid(missing)).filter(station => missing.includes(station?.stationuuid))
      : [];
    const next = found.length ? writeRadioFavorites([...readRadioFavorites(), ...found.map(trimStation)]) : null;
    retirePersistedStations(ids);
    return next;
  } catch {
    // Retry on a later visit.
    return null;
  } finally {
    migrating = false;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useRadioFavorites(): readonly RadioStation[] {
  return useSyncExternalStore(subscribe, readRadioFavorites, () => EMPTY);
}
