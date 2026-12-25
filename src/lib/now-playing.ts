/**
 * Listening on Riftn
 * ==================
 * While someone plays a song post, a music video post or a radio station on
 * Riftn, their profile shows a "Listening on Riftn" card (cover, title,
 * artist, live progress bar, "Listen along"). On by default; Settings >
 * Privacy > "Show what I'm listening to" turns it off (`customs.showListening`,
 * the same key in the app). The API checks the switch, blocks and private
 * accounts before it hands a card out.
 *
 * This module is the reporting half. Players tell it when a track starts,
 * pauses, resumes, jumps or stops; it sends that to the API (plus a heartbeat
 * every minute while playing, so a closed tab's card goes away by itself).
 * Players that already drive the OS media session report through it
 * (`listen` on the claimed track); the feed's inline song player reports
 * directly.
 *
 * Only one thing plays at a time, so there is only one current entry: a new
 * start replaces it, and a stop from anyone but its owner is ignored.
 *
 * @module lib/now-playing
 */
import { useQuery } from '@tanstack/react-query';
import { DEHUB_API_REQUEST_BASE, apiCall, getAuthToken } from '@/lib/api/dehub/core';

export const SHOW_LISTENING_CUSTOMS_KEY = 'showListening';

export type ListenKind = 'song' | 'video' | 'radio';

/** What a player is playing, as the card names it. */
export interface ListenItem {
  kind: ListenKind;
  /** Post tokenId (song/video) or radio-browser station uuid. */
  id: string;
  /** Radio only: posts are named by the API from the post itself. */
  title?: string;
  artist?: string;
  artwork?: string | null;
}

/** A card as the API hands it out. */
export interface NowPlayingCard {
  kind: ListenKind;
  id: string;
  title: string;
  artist: string;
  artistAddress?: string;
  /** Post: stored image path. Radio: full URL. */
  artwork?: string;
  audioUrl?: string;
  /** Seconds into the track when the API answered. */
  position: number;
  duration: number;
  paused: boolean;
  at: string;
}

export const HEARTBEAT_MS = 60_000;
/** A jump in the playhead bigger than this is a seek worth telling the API about. */
const SEEK_JUMP_S = 4;
/** Coalesce a burst of changes (track change = stop + start) into one send. */
const SEND_DELAY_MS = 600;

export function getShowListening(customs: Record<string, unknown> | null | undefined): boolean {
  const v = customs?.[SHOW_LISTENING_CUSTOMS_KEY];
  return !(v === 'off' || v === false);
}

/** Read-merge-resend: the API does not merge customs. */
export function mergeShowListening(customs: Record<string, string> | undefined | null, on: boolean): Record<string, string> {
  return { ...(customs ?? {}), [SHOW_LISTENING_CUSTOMS_KEY]: on ? 'on' : 'off' };
}

interface Current {
  owner: string;
  item: ListenItem;
  paused: boolean;
  /** Playhead (s) at `posAt` (ms). */
  pos: number;
  posAt: number;
  duration: number;
}

let current: Current | null = null;
/** What the API last heard, to spot seeks and skip repeats. */
let sent: { key: string; paused: boolean; pos: number; at: number } | null = null;
let sendTimer: ReturnType<typeof setTimeout> | null = null;
let heartbeat: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

const keyOf = (item: ListenItem) => `${item.kind}:${item.id}`;
const finite = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

function playheadNow(c: Current, now = Date.now()): number {
  return c.paused ? c.pos : c.pos + (now - c.posAt) / 1000;
}

let version = 0;

function notify() {
  version++;
  for (const fn of listeners) fn();
}

function body(c: Current | null) {
  if (!c) return { stop: true };
  return {
    kind: c.item.kind,
    id: c.item.id,
    position: Math.round(playheadNow(c)),
    duration: Math.round(c.duration),
    paused: c.paused,
    ...(c.item.kind === 'radio' ? { title: c.item.title, artist: c.item.artist, artwork: c.item.artwork || undefined } : {}),
  };
}

async function sendNow(keepalive = false) {
  if (sendTimer) { clearTimeout(sendTimer); sendTimer = null; }
  const c = current;
  const token = getAuthToken();
  if (!token) return;
  if (!c && !sent) return;
  sent = c ? { key: keyOf(c.item), paused: c.paused, pos: playheadNow(c), at: Date.now() } : null;
  try {
    if (keepalive) {
      // The page is going away: apiCall's fetch would be cancelled with it.
      await fetch(`${DEHUB_API_REQUEST_BASE}/api/users/now_playing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body(c)),
        keepalive: true,
      });
      return;
    }
    await apiCall('/api/users/now_playing', { method: 'POST', requiresAuth: true, timeoutMs: 8000, body: body(c) });
  } catch {
    // Best effort: the next change or heartbeat tries again.
  }
}

function scheduleSend() {
  if (sendTimer) clearTimeout(sendTimer);
  sendTimer = setTimeout(() => void sendNow(), SEND_DELAY_MS);
}

function syncHeartbeat() {
  const want = !!current && !current.paused;
  if (want && !heartbeat) heartbeat = setInterval(() => void sendNow(), HEARTBEAT_MS);
  if (!want && heartbeat) { clearInterval(heartbeat); heartbeat = null; }
}

/** A player started (or changed track). Replaces whatever was playing. */
export function listenStart(owner: string, item: ListenItem, opts: { position?: number; duration?: number; paused?: boolean } = {}) {
  const prev = current;
  const same = prev && prev.owner === owner && keyOf(prev.item) === keyOf(item);
  current = {
    owner,
    item,
    paused: !!opts.paused,
    pos: finite(opts.position) || (same ? playheadNow(prev!) : 0),
    posAt: Date.now(),
    duration: finite(opts.duration) || (same ? prev!.duration : 0),
  };
  syncHeartbeat();
  notify();
  if (!sent || sent.key !== keyOf(item) || sent.paused !== current.paused) scheduleSend();
}

/** Play/pause from the owner. */
export function listenPlaying(owner: string, playing: boolean) {
  const c = current;
  if (!c || c.owner !== owner || c.paused === !playing) return;
  c.pos = playheadNow(c);
  c.posAt = Date.now();
  c.paused = !playing;
  syncHeartbeat();
  notify();
  scheduleSend();
}

/** The owner's playhead, as often as it likes: only real jumps go out. */
export function listenPosition(owner: string, position: number, duration?: number) {
  const c = current;
  if (!c || c.owner !== owner || !Number.isFinite(position) || position < 0) return;
  const expected = playheadNow(c);
  c.pos = position;
  c.posAt = Date.now();
  if (finite(duration)) c.duration = duration as number;
  if (Math.abs(position - expected) > SEEK_JUMP_S) {
    notify();
    scheduleSend();
  }
}

/** The owner stopped. Ignored when something else has already taken over. */
export function listenStop(owner: string) {
  if (!current || current.owner !== owner) return;
  current = null;
  syncHeartbeat();
  notify();
  scheduleSend();
}

/** What this device is playing right now (own profile reads it instantly). */
type LocalListening = ListenItem & { position: number; duration: number; paused: boolean };
let snap: { c: Current | null; v: number; value: LocalListening | null } | null = null;

/**
 * Same object until something changes (useSyncExternalStore needs a stable
 * snapshot, or React re-renders forever and the page crashes).
 */
export function getLocalListening(): LocalListening | null {
  const c = current;
  if (snap && snap.c === c && snap.v === version) return snap.value;
  const value = c ? { ...c.item, position: playheadNow(c), duration: c.duration, paused: c.paused } : null;
  snap = { c, v: version, value };
  return value;
}

export function subscribeLocalListening(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

if (typeof window !== 'undefined') {
  // Closing the tab: say so, so the card goes now rather than in 3 minutes.
  window.addEventListener('pagehide', () => {
    if (current || sent) {
      current = null;
      syncHeartbeat();
      void sendNow(true);
    }
  });
}

export async function fetchNowPlaying(address: string): Promise<NowPlayingCard | null> {
  const res = await apiCall<{ result?: NowPlayingCard | null }>(
    `/api/users/now_playing/${encodeURIComponent(address.toLowerCase())}`,
    { timeoutMs: 8000 },
  );
  return res?.result ?? null;
}

/** Someone's card; refreshed every 30 s while the profile is open. */
export function useNowPlaying(address: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ['now-playing', address?.toLowerCase()],
    queryFn: () => fetchNowPlaying(address as string),
    enabled: enabled && !!address,
    staleTime: 20_000,
    refetchInterval: enabled ? 30_000 : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

/** Test hook. */
export function _resetNowPlayingForTests() {
  current = null;
  sent = null;
  if (sendTimer) clearTimeout(sendTimer);
  sendTimer = null;
  if (heartbeat) clearInterval(heartbeat);
  heartbeat = null;
  listeners.clear();
}
