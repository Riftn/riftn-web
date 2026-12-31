/**
 * The phone menu's default groups.
 *
 * The menu used to be one grid of 40+ tiles. It now sorts them into five
 * groups, shown as tabs (default), as headed sections or as folders, picked in
 * Settings > Layout (lib/menu-layout). Same groups and order in the app
 * (riftn-mobile libs/menuGroups.ts), keyed there by the same ids.
 *
 * Keyed by NAV_ITEMS label. Home is left out on purpose: the bottom bar and the
 * logo already go home, and it kept the Main tab at a clean 3x3. A page in
 * NAV_ITEMS that no group names still shows, at the end of the last group, so a
 * new page can never fall out of the menu (src/test/menu-groups.test.ts checks
 * every page has a home).
 */
import { createContext } from 'react';
import type { NavItem } from '@/types/app.types';
import type { MenuGroupMoves } from '@/lib/menu-group-moves';
import { navItemId } from './nav-item-id';

export type MenuGroupId = 'favorites' | 'main' | 'create' | 'discover' | 'money' | 'riftn';

export interface MenuGroupDef {
  id: MenuGroupId;
  labelKey: string;
  fallback: string;
  labels: readonly string[];
}

export const MENU_GROUPS: readonly (MenuGroupDef & { id: Exclude<MenuGroupId, 'favorites'> })[] = [
  { id: 'main', labelKey: 'nav.groups.main', fallback: 'Main', labels: ['Profile', 'Explore', 'Notifications', 'Messages', 'Communities', 'Bookmarks', 'Assistant', 'Wallet', 'Settings'] },
  { id: 'create', labelKey: 'nav.groups.create', fallback: 'Create', labels: ['My Files', 'Creator', 'Editor', 'Import', 'Packs'] },
  { id: 'discover', labelKey: 'nav.groups.discover', fallback: 'Discover', labels: ['Live TV', 'Music', 'Stages', 'Books', 'Friends', 'Events', 'Arcade', 'PlayCoins', 'Apps', 'Leaderboard', 'Stats', 'AI Agents', 'Creators'] },
  { id: 'money', labelKey: 'nav.groups.money', fallback: 'Money', labels: ['Earnings', 'Staking', 'SuperPowers', 'NFT Market', 'Usernames', 'Accounts', 'Bounties', 'Affiliate', 'Advertise on Riftn', 'Advertising', 'Stores'] },
  { id: 'riftn', labelKey: 'nav.groups.riftn', fallback: 'Riftn', labels: ['Feature Requests', 'Feedback', 'Governance', 'Moderation', 'DAO', 'Careers', 'Guide', 'Compare Riftn', 'Docs', 'Blog', 'Connect AI'] },
];

/**
 * The desktop side menu's groups: the same, but Arcade sits in Main, right
 * above Communities. The phone menu and the app keep it in Discover.
 */
export const DESKTOP_MENU_GROUPS: typeof MENU_GROUPS = MENU_GROUPS.map((def) => {
  if (def.id === 'main') return { ...def, labels: def.labels.flatMap((label) => (label === 'Communities' ? ['Arcade', label] : [label])) };
  return { ...def, labels: def.labels.filter((label) => label !== 'Arcade') };
});

/**
 * The Favorites tab (lib/menu-favorites): first, before Main, holding the
 * pages the person starred in their own order. Shown even when empty, with a
 * hint, so people find it. Not part of MENU_GROUPS: pages never live there by
 * default and are never moved into it, only copied.
 */
export function favoritesGroup(items: readonly NavItem[], favoriteIds: readonly string[]): MenuGroup {
  const byId = new Map(items.map((item) => [navItemId(item), item]));
  return {
    id: 'favorites',
    labelKey: 'nav.groups.favorites',
    fallback: 'Favorites',
    labels: [],
    items: favoriteIds.map((id) => byId.get(id)).filter((item): item is NavItem => !!item),
  };
}

/** Shown only by the menu search, never in a group. */
export const MENU_UNGROUPED = new Set(['Home']);

/**
 * Pages that are off by default: no tile in their group (and hidden on
 * the desktop rail) until the person adds them. They stay in Edit favorites,
 * the menu search, and the group they are moved to.
 *
 * Empty on purpose: NFTs & Fractions, Usernames and Accounts are on by
 * default, side by side in Money, so Reset menu order brings them back
 * instead of hiding them (Requests e7e520d0).
 * Same list in the app (riftn-mobile libs/menuGroups.ts MENU_OFF_BY_DEFAULT).
 */
export const MENU_OFF_BY_DEFAULT: ReadonlySet<string> = new Set<string>();

export interface MenuGroup extends MenuGroupDef {
  items: NavItem[];
  /** Off-by-default pages that belong here: listed in Edit favorites only. */
  extras?: NavItem[];
}

/** The group a page sits in by default, if any. */
export function defaultMenuGroupOf(item: NavItem): Exclude<MenuGroupId, 'favorites'> | null {
  return MENU_GROUPS.find((def) => def.labels.includes(item.label))?.id ?? null;
}

/** Same, for the desktop side menu. */
export function desktopMenuGroupOf(item: NavItem): Exclude<MenuGroupId, 'favorites'> | null {
  return DESKTOP_MENU_GROUPS.find((def) => def.labels.includes(item.label))?.id ?? null;
}

/** Which default group the tiles go by: the phone's, unless the desktop side menu holds them. */
export const MenuHomeContext = createContext(defaultMenuGroupOf);

/**
 * Sort the visible rows into the groups, in each group's default order. Pages
 * the person moved to another group (lib/menu-group-moves) go to the end of
 * that group instead; the dragged menu order then places them within it.
 */
export function groupMenuItems(items: readonly NavItem[], moves: MenuGroupMoves = {}, defs = MENU_GROUPS): MenuGroup[] {
  const byLabel = new Map(items.map((item) => [item.label, item]));
  const movedTo = (item: NavItem) => moves[navItemId(item)];
  const placed = new Set<string>(MENU_UNGROUPED);
  const groups = defs.map((def) => {
    const groupItems: NavItem[] = [];
    const extras: NavItem[] = [];
    for (const label of def.labels) {
      const item = byLabel.get(label);
      if (!item) continue;
      const target = movedTo(item);
      if (target && target !== def.id) continue;
      if (!target && MENU_OFF_BY_DEFAULT.has(label)) { extras.push(item); placed.add(label); continue; }
      groupItems.push(item); placed.add(label);
    }
    return extras.length ? { ...def, items: groupItems, extras } : { ...def, items: groupItems };
  });
  for (const item of items) {
    if (placed.has(item.label)) continue;
    const target = movedTo(item);
    const group = target ? groups.find((g) => g.id === target) : undefined;
    if (group) { group.items.push(item); placed.add(item.label); }
  }
  const leftovers = items.filter((item) => !placed.has(item.label));
  if (leftovers.length) groups[groups.length - 1].items.push(...leftovers);
  // A group with nothing in it (Kids Mode keeps only a few pages) is dropped.
  return groups.filter((group) => group.items.length > 0);
}
