/**
 * How your lists look: a colour, an icon and a cover picture per list.
 *
 * Kept beside the lists in a preference of its own (`followGroupLooks`), never
 * inside `followGroups`: an older app that saves the lists only knows their
 * name and people, and would drop anything else it finds there.
 *
 * @module lib/follow-group-looks
 */

import { useSyncExternalStore } from 'react';

export const LIST_COLORS = {
  red: '#C93A3A',
  orange: '#B9560F',
  amber: '#8A6400',
  green: '#23804A',
  teal: '#0F7678',
  blue: '#2C66C4',
  violet: '#7449C8',
  pink: '#B83878',
} as const;
export type ListColor = keyof typeof LIST_COLORS;

export const LIST_ICONS = ['people', 'star', 'music', 'game', 'video', 'camera', 'work', 'coins', 'gem', 'trophy', 'home', 'gift'] as const;
export type ListIcon = (typeof LIST_ICONS)[number];

export interface ListLook {
  color?: ListColor;
  icon?: ListIcon;
  cover?: string;
}
export type ListLooks = Record<string, ListLook>;

export const LIST_LOOKS_PREF_KEY = 'followGroupLooks';
const STORAGE_KEY = 'follow-group-looks';
const CHANGE_EVENT = 'follow-group-looks-changed';
const EMPTY: ListLooks = {};

/** Anything out of storage or off the wire goes through here before use. */
export function sanitiseListLooks(value: unknown): ListLooks {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return EMPTY;
  const looks: ListLooks = {};
  for (const [id, entry] of Object.entries(value).slice(0, 40)) {
    if (!id || !entry || typeof entry !== 'object') continue;
    const raw = entry as Record<string, unknown>;
    const look: ListLook = {};
    if (Object.keys(LIST_COLORS).includes(raw.color as string)) look.color = raw.color as ListColor;
    if (LIST_ICONS.includes(raw.icon as ListIcon)) look.icon = raw.icon as ListIcon;
    if (typeof raw.cover === 'string' && raw.cover.length <= 500 && /^https:\/\//i.test(raw.cover)) look.cover = raw.cover;
    if (Object.keys(look).length) looks[id] = look;
  }
  return looks;
}

let cache: ListLooks | null = null;

export function readListLooks(): ListLooks {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    cache = raw ? sanitiseListLooks(JSON.parse(raw)) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

export function writeListLooks(looks: ListLooks) {
  cache = sanitiseListLooks(looks);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    /* private mode / quota: the in-memory copy still serves this session */
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  // Same-tab writes already updated the cache, even when storage is full.
  const external = (event: StorageEvent) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    cache = null;
    onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', external);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', external);
  };
}

export function useListLooks(): ListLooks {
  return useSyncExternalStore(subscribe, readListLooks, () => EMPTY);
}
