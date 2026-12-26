/**
 * Feed View
 * =========
 * How the Home feed page draws its posts, on every feed tab at once:
 *
 * - `posts`: full posts one under the other (the look the feed always had).
 * - `list` (shown as "Wide"): the feed takes the whole width, like a video
 *   site. Home and Videos become a grid of big thumbnails with the title,
 *   channel, views and date under them; Shorts, Images, Music and Live each
 *   lay out their own content across the width.
 * - `grid`: small tiles, like a profile grid (also full width).
 *
 * One pick for the whole feed, so switching tabs never drops back to the old
 * column. It is stored as `{ home, videos }` (always equal now) because the
 * app and older clients read that shape. Read on the feed's hot path
 * (localStorage, synchronously) and saved to the account as `feedViewMode`,
 * the same key the app reads, so the pick follows the reader.
 * ViewingPreferencesSync owns the inbound half.
 *
 * @module lib/feed-view-mode
 */

import { createContext, useContext, useSyncExternalStore } from 'react';

export type FeedViewMode = 'posts' | 'list' | 'grid';
export type FeedViewTab = 'home' | 'videos';
export type FeedViewModes = Record<FeedViewTab, FeedViewMode>;

export const FEED_VIEW_PREF_KEY = 'feedViewMode';
export const DEFAULT_FEED_VIEW_MODES: FeedViewModes = { home: 'posts', videos: 'posts' };

const STORAGE_KEY = 'feed-view-mode';
const CHANGE_EVENT = 'feed-view-mode-changed';

function normaliseMode(value: unknown): FeedViewMode {
  return value === 'list' || value === 'grid' ? value : 'posts';
}

/** One mode for every tab. Older saves could differ per tab: Home's pick wins. */
export function normaliseFeedViewModes(value: unknown): FeedViewModes {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const mode = normaliseMode(raw.home);
  return { home: mode, videos: mode };
}

/** The `{ home, videos }` value saved for one pick. */
export function feedViewModesFor(mode: FeedViewMode): FeedViewModes {
  return { home: mode, videos: mode };
}

// useSyncExternalStore wants the same object back while nothing changed.
let cachedRaw: string | null | undefined;
let cachedModes: FeedViewModes = DEFAULT_FEED_VIEW_MODES;

export function readFeedViewModes(): FeedViewModes {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return cachedModes;
  }
  if (raw === cachedRaw) return cachedModes;
  cachedRaw = raw;
  try {
    cachedModes = normaliseFeedViewModes(raw ? JSON.parse(raw) : null);
  } catch {
    cachedModes = DEFAULT_FEED_VIEW_MODES;
  }
  return cachedModes;
}

export function readFeedViewMode(): FeedViewMode {
  return readFeedViewModes().home;
}

export function writeFeedViewModes(modes: FeedViewModes) {
  const next = normaliseFeedViewModes(modes);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode / quota: keep the pick for this session.
    cachedRaw = undefined;
    cachedModes = next;
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useFeedViewModes(): FeedViewModes {
  return useSyncExternalStore(subscribe, readFeedViewModes, () => DEFAULT_FEED_VIEW_MODES);
}

// The desktop theme owns a temporary display choice. Keep the stored modes
// untouched: ViewingPreferencesSync also sends them to phones.
export const ImmersiveDesktopContext = createContext<{
  mode: FeedViewMode;
  select: (mode: FeedViewMode) => void;
  post: boolean;
} | null>(null);

// Tablet discovery uses list cards without mounting the desktop guide.
export const ImmersiveTabletContext = createContext<{ mode: FeedViewMode; select: (mode: FeedViewMode) => void } | null>(null);
export const useImmersiveTablet = () => useContext(ImmersiveTabletContext);

export const useImmersiveDesktop = () => useContext(ImmersiveDesktopContext);

/** The feed's view, the same on every tab. */
export function useFeedViewMode(): FeedViewMode {
  const saved = useFeedViewModes();
  const tablet = useImmersiveTablet();
  return useImmersiveDesktop()?.mode ?? tablet?.mode ?? saved.home;
}

// ── Wide feed ───────────────────────────────────────────────────────────────
// Wide and Grid read like a video site: on desktop the right rail (chat,
// hashtags) steps aside and the feed takes the whole width, on every feed tab.
// AppLayout gates this on the feed routes; sheets and dialogs keep the normal
// column width (AppLayout publishes it as --app-main-width).

function readFeedWide(): boolean {
  return readFeedViewMode() !== 'posts';
}

/** True while the feed is drawn Wide or Grid. Gate it on the route. */
export function useFeedWide(): boolean {
  return useSyncExternalStore(subscribe, readFeedWide, () => false);
}

// ── List columns ────────────────────────────────────────────────────────────
// How many videos a List row holds at this width. Mirrors the breakpoints of
// [data-feed-view-list-grid] in feed-view.css, so shelves (Shorts, carousels)
// land after a full row instead of leaving a row half empty.

export function listColumnsFor(width: number): number {
  if (width >= 2200) return 5;
  if (width >= 1280) return 4;
  if (width >= 1024) return 3;
  if (width >= 768) return 2;
  return 1;
}

// React checks external stores again during commit. In that phase a fresh
// innerWidth read can force layout of the entire newly mounted feed.
// Invalidate even between mounts and before subscribers can read the cache.
let viewportWidth: number | undefined;
const resizeListeners = new Set<() => void>();
function invalidateWidth() {
  viewportWidth = undefined;
  resizeListeners.forEach(notify => notify());
}
if (typeof window !== 'undefined') {
  window.addEventListener('resize', invalidateWidth);
  window.addEventListener('pageshow', invalidateWidth);
}

function subscribeResize(onChange: () => void) {
  resizeListeners.add(onChange);
  return () => { resizeListeners.delete(onChange); };
}

export function immersiveColumnsFor(width: number): number {
  if (width >= 2200) return 5;
  if (width >= 1680) return 4;
  if (width >= 1200) return 3;
  return width >= 640 ? 2 : 1;
}

export function useListColumns(): number {
  const tablet = useImmersiveTablet();
  return useWidthColumns(useImmersiveDesktop() || tablet ? immersiveColumnsFor : listColumnsFor);
}

// ── Wide columns for the other tabs ─────────────────────────────────────────
// Shorts and Images in Wide/Grid: how many tiles a row holds at this width.
// Grid packs one more per row than Wide.

export function wideShortsColumnsFor(width: number, mode: FeedViewMode): number {
  const base = width >= 2200 ? 8 : width >= 1536 ? 6 : width >= 1280 ? 5 : width >= 1024 ? 4 : width >= 768 ? 3 : 2;
  return mode === 'grid' ? base + 1 : base;
}

export function wideImagesColumnsFor(width: number, mode: FeedViewMode): number {
  const base = width >= 2200 ? 7 : width >= 1536 ? 6 : width >= 1280 ? 5 : width >= 1024 ? 4 : 3;
  return mode === 'grid' ? base + 1 : base;
}

/** A column count that follows the window width. */
export function useWidthColumns(columnsFor: (width: number) => number): number {
  return useSyncExternalStore(subscribeResize, () => columnsFor(viewportWidth ??= window.innerWidth), () => columnsFor(0));
}
