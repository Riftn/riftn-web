/**
 * Nav order
 * =========
 * The order a person dragged their menus into. Three lists, one per surface:
 *
 *   - `menu` the phone menu sheet's tile grid (shared with the app's drawer)
 *   - `rail` the desktop side panel
 *   - `bar`  the phone bottom nav pill (shared with the app's bottom bar)
 *
 * Each is a list of ids, never of items: an id is the destination's i18n key
 * (`nav.home`, `nav.notifications`), which is what the app keys the same
 * destinations by, so an order set on the phone carries over to the app.
 *
 * Saved to localStorage first (instant paint, and the whole story when signed
 * out) and pushed to the account's preference blob when signed in, so the
 * order follows the account to other devices. The inbound half is registered
 * once in ViewingPreferencesSync.
 *
 * Kept small and dependency free: the bottom bar reads it on the boot path.
 *
 * @module lib/nav-order
 */

import { useSyncExternalStore } from 'react';

/**
 * Three are not orders but ride the same store, all for the desktop rail:
 * `railHidden`, the rows a person unticked in the rail's Edit menu;
 * `railTop`, rows dragged into the block above the groups (`!id`: out of it);
 * `railFolded`, the groups folded shut.
 */
export type NavOrderSurface = 'menu' | 'rail' | 'bar' | 'home' | 'railHidden' | 'railTop' | 'railFolded';

/** Lists that name rows without ordering them: a retired id must not pull its new home in. */
const RAW_SURFACES: ReadonlySet<NavOrderSurface> = new Set<NavOrderSurface>(['railHidden', 'railTop', 'railFolded']);

/** Keys in the account's preference blob. Same names in dehub-mobile. */
export const NAV_ORDER_PREF_KEYS: Record<NavOrderSurface, string> = {
  menu: 'menuOrder',
  rail: 'railOrder',
  bar: 'barOrder',
  home: 'homeShortcuts',
  railHidden: 'railHidden',
  railTop: 'railTop',
  railFolded: 'railFolded',
};

const STORAGE_PREFIX = 'dehub.navOrder.';
const CHANGE_EVENT = 'nav-order-changed';
const EMPTY: string[] = [];
const MAX_IDS = 200;

/**
 * Menu rows that were folded into another page. A saved order, pin or
 * favourite that still names one points at the page that took it over.
 * Same list in riftn-mobile libs/navOrder.ts (with the app's own ids).
 */
export const RETIRED_NAV_IDS: Readonly<Record<string, string>> = {
  // Activity became the market page's Activity tab.
  'nav.activity': 'nftMarket.title',
  // The separate Market row (once Fractions) folded into NFTs & Fractions,
  // which opens the same page.
  'fractions.title': 'nftMarket.title',
  // Migrate all is the Full migration tab of the same page.
  'migrate.title': 'nav.converter',
};

// Renamed rows keep their original shared id, including in hidden lists:
// the Market (once Fractions) and NFTs & Fractions (once NFT Market).
const SHARED_IDS: Readonly<Record<string, string>> = {
  'nav.market': 'fractions.title',
  'fractions.tabCollect': 'nftMarket.title',
  // Same row; its label moved to a key that ships in the first paint.
  'nav.nftMarket': 'nftMarket.title',
  // Import, once Converter.
  'converter.import': 'nav.converter',
};
const sharedId = (id: string) => SHARED_IDS[id] ?? id;

/** The id to keep for a saved id: its new home if the row was retired. */
const isRetired = (id: string) => Object.prototype.hasOwnProperty.call(RETIRED_NAV_IDS, id);
export const liveNavId = (id: string): string => {
  if (isRetired(id)) return RETIRED_NAV_IDS[id];
  const shared = sharedId(id);
  return isRetired(shared) ? RETIRED_NAV_IDS[shared] : shared;
};

/**
 * `retire`: swap retired ids for the page that took them over. Off for
 * `railHidden`, where it would hide that page instead.
 */
export function sanitiseNavOrder(value: unknown, retire = false): string[] {
  if (!Array.isArray(value)) return EMPTY;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') continue;
    const id = retire ? liveNavId(raw) : sharedId(raw);
    if (!id || id.length > 80 || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_IDS) break;
  }
  return out;
}

// One parsed snapshot per surface, keyed on the raw string, so
// useSyncExternalStore gets a stable array until the stored value changes.
const cache = new Map<NavOrderSurface, { raw: string | null; ids: string[] }>();

export function readNavOrder(surface: NavOrderSurface): string[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_PREFIX + surface);
  } catch {
    raw = null;
  }
  const hit = cache.get(surface);
  if (hit && hit.raw === raw) return hit.ids;
  let ids = EMPTY;
  if (raw) {
    try {
      ids = sanitiseNavOrder(JSON.parse(raw), !RAW_SURFACES.has(surface));
    } catch {
      ids = EMPTY;
    }
  }
  cache.set(surface, { raw, ids });
  return ids;
}

export function writeNavOrder(surface: NavOrderSurface, ids: string[]) {
  const clean = sanitiseNavOrder(ids, !RAW_SURFACES.has(surface));
  try {
    if (clean.length) localStorage.setItem(STORAGE_PREFIX + surface, JSON.stringify(clean));
    else localStorage.removeItem(STORAGE_PREFIX + surface);
  } catch {
    /* private mode / quota: the order still applies until reload */
    cache.set(surface, { raw: clean.length ? JSON.stringify(clean) : null, ids: clean });
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: surface }));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useNavOrder(surface: NavOrderSurface): string[] {
  return useSyncExternalStore(subscribe, () => readNavOrder(surface), () => EMPTY);
}

// The Colourful desktop grid and phone sheet share menuOrder with the
// native drawer. Keep its saved ids independent of web label translations.
const drawerIds = new Map([
  ['myFiles.navTile', 'myFiles.title'],
  ['chatTabs.sFriends', 'network.friends'],
  ['feed.music', 'nav.music'],
]);
const drawerId = (id: string) => drawerIds.get(id) ?? id;

export function applyMenuOrder<T>(items: T[], order: string[], idOf: (item: T) => string): T[] {
  return applyNavOrder(items, order.map(drawerId), (item) => drawerId(idOf(item)));
}

export function mergeMenuOrder(previous: string[], visible: string[]): string[] {
  return mergeNavOrder(previous.map(drawerId), visible.map(drawerId));
}

/**
 * Put `items` in the saved order. Anything the saved order doesn't know (a
 * destination added since, or one only the other platform has) keeps its
 * default spot: it goes straight after the item it follows by default.
 */
export function applyNavOrder<T>(items: T[], order: string[], idOf: (item: T) => string): T[] {
  if (!order.length) return items;
  const byId = new Map<string, T>();
  items.forEach((item) => byId.set(liveNavId(idOf(item)), item));
  const placed: T[] = [];
  const used = new Set<string>();
  for (const id of sanitiseNavOrder(order, true)) {
    const item = byId.get(id);
    if (item !== undefined && !used.has(id)) {
      placed.push(item);
      used.add(id);
    }
  }
  if (used.size === items.length) return placed;
  items.forEach((item, index) => {
    const id = liveNavId(idOf(item));
    if (used.has(id)) return;
    // Find the nearest default predecessor that is already placed.
    let at = 0;
    for (let i = index - 1; i >= 0; i -= 1) {
      const prev = placed.indexOf(items[i]);
      if (prev >= 0) {
        at = prev + 1;
        break;
      }
    }
    placed.splice(at, 0, item);
    used.add(id);
  });
  return placed;
}

/**
 * The full list to save after a drag. `visible` is the new order of what was
 * on screen; ids the screen didn't show (filtered out here, or only known to
 * the other platform) keep their place after the id they followed before.
 */
export function mergeNavOrder(previous: string[], visible: string[]): string[] {
  previous = sanitiseNavOrder(previous, true);
  const result = [...sanitiseNavOrder(visible, true)];
  const inResult = new Set(result);
  previous.forEach((id, index) => {
    if (inResult.has(id)) return;
    let at = 0;
    for (let i = index - 1; i >= 0; i -= 1) {
      const prev = result.indexOf(previous[i]);
      if (prev >= 0) {
        at = prev + 1;
        break;
      }
    }
    result.splice(at, 0, id);
    inResult.add(id);
  });
  return result;
}
