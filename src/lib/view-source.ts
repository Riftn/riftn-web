/**
 * Where a view came from, and the reach beacon
 * =============================================
 * Post Info > Reach shows "Where views came from" and "Impressions". Both come
 * from here:
 *
 *   - an impression is the post being on someone's screen anywhere: a feed
 *     card, a profile grid tile, a search result;
 *   - a view is the one view-tracker already counts, tagged with the place it
 *     happened.
 *
 * The place is read off the route at the moment of the event. A post page
 * (its own screen) has no place of its own, so it takes the place the person
 * opened it from: the screen before it, a notification, or, when the post page
 * is where they landed, a link from outside.
 *
 * Batched to POST /api/post-stats/reach every few seconds, signed in or out.
 * This never changes a view count; losing a batch only loses a tally.
 */

import { getAuthToken } from '@/lib/api/dehub/core';
import { API_ORIGIN } from '@/lib/api/api-origin';
import { getAnonViewerId } from '@/lib/anon-view-id';
import { shownTestVersion } from '@/lib/post-test';

export type ViewSource =
  | 'feed'
  | 'shorts'
  | 'profile'
  | 'search'
  | 'link'
  | 'notification'
  | 'chat'
  | 'community'
  | 'other';

type Surface = ViewSource | 'post';

const FEED_PATHS = new Set(['', '/', '/app', '/explore', '/videos', '/images', '/music', '/live', '/following', '/top-100', '/radio', '/stages']);

/** Which kind of place a route is. 'post' = a single post's own page. */
export function surfaceFor(pathname: string, search = ''): Surface {
  const path = (pathname || '/').toLowerCase().replace(/\/+$/, '');
  const bare = path.startsWith('/app/') ? path.slice(4) : path === '/app' ? '' : path;
  const q = new URLSearchParams(search);

  if (/^\/(post|posts|video|moment|clip|newpost)\/[^/]+/.test(bare)) return 'post';
  if (bare === '/explore' && q.get('q')) return 'search';
  if (bare === '/shorts') return 'shorts';
  if (FEED_PATHS.has(bare)) return 'feed';
  if (bare === '/profile' || bare.startsWith('/profile/')) return 'profile';
  if (bare.startsWith('/notifications')) return 'notification';
  if (bare.startsWith('/messages') || bare.startsWith('/chat')) return 'chat';
  if (bare.startsWith('/communities')) return 'community';
  if (bare.startsWith('/search')) return 'search';
  // /:username — one segment that isn't a known page is a profile.
  if (/^\/@?[a-z0-9_.-]{2,32}$/.test(path) && !path.startsWith('/app')) return 'profile';
  return 'other';
}

let currentPath: string | null = null;
let currentSurface: Surface | null = null;
/** Where the current post page was opened from. */
let entrySource: ViewSource | null = null;
/** Set by a push notification tap; claimed by the next post page. */
let pendingEntry: ViewSource | null = null;

/** Called on every navigation (see page-view-tracker). */
export function noteRoute(pathname: string, search = ''): void {
  const key = pathname + search;
  if (key === currentPath) return;
  const next = surfaceFor(pathname, search);
  if (next === 'post') {
    if (pendingEntry) entrySource = pendingEntry;
    else if (currentSurface && currentSurface !== 'post') entrySource = currentSurface;
    else if (!currentSurface) entrySource = 'link'; // landed here from outside
    // post → post keeps the place the first one was opened from
  } else {
    entrySource = null;
  }
  pendingEntry = null;
  currentPath = key;
  currentSurface = next;
}

/** The place a view or impression happening right now came from. */
export function currentViewSource(): ViewSource {
  if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== currentPath) {
    noteRoute(window.location.pathname, window.location.search);
  }
  if (currentSurface === 'post') return entrySource ?? 'link';
  return currentSurface ?? 'other';
}

// ── Beacon ─────────────────────────────────────────────────────────────────

type Kind = 'imp' | 'view';
interface ReachEvent { t: number; k: Kind; s: ViewSource; /** Cover and title shown, on a post under test. */ c?: number; n?: number }

const FLUSH_MS = 5000;
const MAX_EVENTS = 100;
const queue: ReachEvent[] = [];
const queued = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

function send(events: ReachEvent[], unloading: boolean): void {
  if (!events.length) return;
  const token = getAuthToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-viewer-id': getAnonViewerId() };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    fetch(`${API_ORIGIN}/api/post-stats/reach`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ events }),
      keepalive: unloading,
    }).catch(() => { /* a lost tally, never the viewer's problem */ });
  } catch {
    /* ignore */
  }
}

export function flushReach(unloading = false): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  while (queue.length) send(queue.splice(0, MAX_EVENTS), unloading);
  queued.clear();
}

function listen(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushReach(true);
  });
  window.addEventListener('pagehide', () => flushReach(true));
  // A push notification tapped while the site is open (public/sw.js).
  navigator.serviceWorker?.addEventListener?.('message', (e: MessageEvent) => {
    if (e?.data?.type === 'dehub:notification-click') pendingEntry = 'notification';
  });
}

/** Count one impression or view of a post at the current place. */
export function queueReach(kind: Kind, tokenId: string | number, source: ViewSource = currentViewSource()): void {
  const t = typeof tokenId === 'number' ? tokenId : parseInt(String(tokenId), 10);
  if (!Number.isInteger(t) || t <= 0) return;
  const key = `${kind}:${t}`;
  if (queued.has(key)) return;
  queued.add(key);
  queue.push({ t, k: kind, s: source, ...shownTestVersion(t) });
  listen();
  if (queue.length >= MAX_EVENTS) flushReach();
  else if (!timer) timer = setTimeout(() => flushReach(), FLUSH_MS);
}

/** Test hook. */
export function __resetViewSource(): void {
  currentPath = null;
  currentSurface = null;
  entrySource = null;
  pendingEntry = null;
  queue.length = 0;
  queued.clear();
}
