/**
 * The order of the phone menu's tabs (Main, Create, Discover, Money, Riftn).
 * Hold a tab in the menu's top bar and drag it along the bar to move it.
 * Favorites always stays first.
 *
 * Saved per device and synced to the account under `menuGroupOrder` (the same
 * key and shape in riftn-mobile): an array of group ids. Groups it doesn't
 * name keep their default place after the ones it does.
 *
 * @module lib/menu-group-order
 */

import { useSyncExternalStore } from 'react';
import { isMenuGroupId, type MenuGroupMoveTarget } from '@/lib/menu-group-moves';

export const MENU_GROUP_ORDER_PREF_KEY = 'menuGroupOrder';
const STORAGE_KEY = 'dehub.menuGroupOrder';
const CHANGE_EVENT = 'menu-group-order-changed';
const EMPTY: readonly MenuGroupMoveTarget[] = Object.freeze([]);

export function sanitiseMenuGroupOrder(value: unknown): readonly MenuGroupMoveTarget[] {
  if (!Array.isArray(value)) return EMPTY;
  const out: MenuGroupMoveTarget[] = [];
  for (const id of value) {
    if (isMenuGroupId(id) && !out.includes(id)) out.push(id);
  }
  return out.length ? out : EMPTY;
}

let cache: { raw: string | null; ids: readonly MenuGroupMoveTarget[] } | null = null;

export function readMenuGroupOrder(): readonly MenuGroupMoveTarget[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORAGE_KEY); } catch { raw = cache?.raw ?? null; }
  if (cache && cache.raw === raw) return cache.ids;
  let ids = EMPTY;
  if (raw) {
    try { ids = sanitiseMenuGroupOrder(JSON.parse(raw)); } catch { ids = EMPTY; }
  }
  cache = { raw, ids };
  return ids;
}

export function writeMenuGroupOrder(ids: readonly string[]): readonly MenuGroupMoveTarget[] {
  const clean = sanitiseMenuGroupOrder(ids);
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

/** Groups in the saved order; Favorites and unnamed groups keep their place. */
export function applyMenuGroupOrder<T extends { id: string }>(groups: readonly T[], order: readonly string[]): T[] {
  if (!order.length) return [...groups];
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  const pinned = groups.filter((group) => group.id === 'favorites');
  const rest = groups
    .filter((group) => group.id !== 'favorites')
    .map((group, i) => ({ group, i }))
    .sort((a, b) => rank(a.group.id) - rank(b.group.id) || a.i - b.i)
    .map(({ group }) => group);
  return [...pinned, ...rest];
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useMenuGroupOrder(): readonly MenuGroupMoveTarget[] {
  return useSyncExternalStore(subscribe, readMenuGroupOrder, () => EMPTY);
}
