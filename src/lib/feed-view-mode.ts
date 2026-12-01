/**
 * Feed View
 * =========
 * How Home and Videos draw their posts:
 *
 * - `posts`: full posts one under the other (the look the feed always had).
 * - `list`: a big thumbnail with the title, the channel, views and date under it.
 * - `grid`: small tiles three across, like a profile grid.
 *
 * One choice per tab, so Home can stay on posts while Videos is a list. Read on
 * the feed's hot path (localStorage, synchronously) and saved to the account as
 * `feedViewMode`, the same key the app reads, so the pick follows the reader.
 * Picked in Settings (FeedViewSetting, Posts by default); ViewingPreferencesSync
 * owns the inbound half.
 *
 * @module lib/feed-view-mode
 */

import { useSyncExternalStore } from 'react';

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

export function normaliseFeedViewModes(value: unknown): FeedViewModes {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return { home: normaliseMode(raw.home), videos: normaliseMode(raw.videos) };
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

export function useFeedViewMode(tab: FeedViewTab): FeedViewMode {
  return useFeedViewModes()[tab];
}

// ── Wide feed ───────────────────────────────────────────────────────────────
// List and Grid read like a video site: on desktop the right rail (chat,
// hashtags) steps aside and the videos take the whole width. HomePage says
// which of the two feeds is on screen; AppLayout asks whether to drop the rail.
// Until HomePage mounts, the first answer is guessed from the URL and the tab
// it restores, so a reload in List never draws the rail and then pulls it.

const TAB_EVENT = 'feed-view-tab-changed';
const HOME_STATE_STORAGE_KEY = 'home-feed-state';
let activeTab: FeedViewTab | null | undefined;

function asViewTab(tab: unknown): FeedViewTab | null {
  return tab === 'home' || tab === 'videos' ? tab : null;
}

function guessActiveTab(): FeedViewTab | null {
  if (typeof window === 'undefined') return null;
  if (window.location.pathname === '/videos') return 'videos';
  try {
    const saved = sessionStorage.getItem(HOME_STATE_STORAGE_KEY);
    if (saved) return asViewTab(JSON.parse(saved)?.tab);
  } catch {
    // Unreadable: fall back to Home.
  }
  return 'home';
}

/** HomePage: the tab now on screen (anything but Home or Videos is null). */
export function setActiveFeedViewTab(tab: string | null) {
  const next = asViewTab(tab);
  if (next === activeTab) return;
  activeTab = next;
  window.dispatchEvent(new CustomEvent(TAB_EVENT));
}

function readFeedWide(): boolean {
  if (activeTab === undefined) activeTab = guessActiveTab();
  return activeTab !== null && readFeedViewModes()[activeTab] !== 'posts';
}

function subscribeWide(onChange: () => void) {
  const off = subscribe(onChange);
  window.addEventListener(TAB_EVENT, onChange);
  return () => {
    off();
    window.removeEventListener(TAB_EVENT, onChange);
  };
}

/** True while Home or Videos is drawn as List or Grid. Gate it on the route. */
export function useFeedWide(): boolean {
  return useSyncExternalStore(subscribeWide, readFeedWide, () => false);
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

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

export function useListColumns(): number {
  return useSyncExternalStore(subscribeResize, () => listColumnsFor(window.innerWidth), () => 1);
}
