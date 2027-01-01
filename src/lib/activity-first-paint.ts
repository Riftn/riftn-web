/**
 * How Home's activity row first appears.
 *
 * The row is put together from many lists (lives, stages, lobbies, Stories,
 * mints, events, TV) and each used to add its tiles the moment it
 * answered, so the row was drawn five or six times in the first seconds and
 * every tile moved. Now it waits for all of them and appears once. A return
 * visit starts from the row that was there last time, and changes once.
 */
import { useEffect, useReducer, useRef, useState } from 'react';
import type { LiveNowItem } from '@/components/app/feeds/LiveNowBar';
import type { Extra } from '@/components/app/stories/activity';
import type { GameLobby } from '@/hooks/use-game-lobbies';
import type { SquareNow } from '@/hooks/use-square-now';
import type { StoryShelfData } from '@/hooks/use-story-shelf';
import type { ShelfTv } from '@/lib/shelf-tv';

/** Everything the row is drawn from. */
export interface ActivityRow {
  live: LiveNowItem[];
  rooms: GameLobby[];
  extras: Extra[];
  tv: ShelfTv | null;
  /** The town hall square while someone is in it. */
  square?: SquareNow | null;
  storiesEnabled: boolean;
  data?: StoryShelfData;
}

const ROW_KEY = 'riftn.activityRow';
/** Read by the boot script in index.html too. */
const LOOK_KEY = 'riftn.activityLook';
/** Older than this, too much has changed to show it again: empty seats instead. */
const FRESH_MS = 30 * 60_000;
/** A list that has not answered by now joins later, all late ones in one go. */
export const LATE_MS = 4000;
export const GIVE_UP_MS = 12_000;

/** Whose row it is, so an account switch never shows the other person's. */
export const rowOwner = (wallet: string | null | undefined, mature: boolean) => `${(wallet ?? '').toLowerCase()}|${mature ? 1 : 0}`;

export function saveActivityRow(owner: string, row: ActivityRow, now = Date.now()) {
  try {
    localStorage.setItem(ROW_KEY, JSON.stringify({ owner, at: now, row }));
  } catch { /* Storage is full or off: the next visit waits for the lists. */ }
}

export function savedActivityRow(owner: string, now = Date.now()): ActivityRow | null {
  try {
    const saved = JSON.parse(localStorage.getItem(ROW_KEY) ?? 'null');
    const row = saved?.row;
    if (saved?.owner !== owner || !(now - saved.at < FRESH_MS) || ![row?.live, row?.rooms, row?.extras].every(Array.isArray)) return null;
    return row;
  } catch {
    return null;
  }
}

export interface RowLook { faces: boolean; count: number; /** The + tile leads the row. */ create: boolean; /** Your story leads it, with the + on it. */ own: boolean }

/** Faces or full pills, and how many, so the empty seats match what lands in them. */
export function rememberRowLook({ faces, count, create, own }: RowLook) {
  try { localStorage.setItem(LOOK_KEY, `${faces ? 'faces' : 'pills'}:${count}:${own ? 2 : create ? 1 : 0}`); } catch { /* The usual look is assumed. */ }
}

export function expectedRowLook(desktop: boolean): RowLook {
  let saved = '';
  try { saved = localStorage.getItem(LOOK_KEY) ?? ''; } catch { /* The usual look is assumed. */ }
  const [look, count, create] = saved.split(':');
  const faces = look ? look === 'faces' : !desktop;
  return { faces, create: create === '1', own: faces && create === '2', count: Math.min(Math.max(Number(count) || (faces ? 7 : 4), 1), faces ? 16 : 6) };
}

/** Live TV is always there, so on its own it says nothing about the rest. */
const anythingIn = (row: ActivityRow) =>
  row.live.length + row.rooms.length + (row.square ? 1 : 0) + row.extras.length + (row.data?.shelf.length ?? 0) > 0;

/**
 * The row to draw: null while there is nothing to show yet, then the saved row
 * or what has answered in time, and from the first complete answer on, `now`.
 */
export function useSteadyRow(now: ActivityRow, ready: boolean, owner: string, saved: ActivityRow | null): ActivityRow | null {
  const seat = useRef<{ owner: string; open: boolean; held: ActivityRow | null } | null>(null);
  if (seat.current?.owner !== owner) {
    // Signing in or out: the row stays up, minus a day that was someone else's.
    const before = seat.current?.open ? now : seat.current?.held;
    seat.current = { owner, open: false, held: saved ?? (before ? { ...before, data: before.data && { ...before.data, shelf: before.data.shelf.filter(entry => !entry.own) } } : null) };
  }
  const [waited, setWaited] = useState({ owner, step: 0 });
  useEffect(() => {
    const timers = [LATE_MS, GIVE_UP_MS].map((ms, i) => window.setTimeout(() => {
      // Nothing left to wait for once the row is open, so no redraw either.
      if (!seat.current?.open) setWaited({ owner, step: i + 1 });
    }, ms));
    return () => timers.forEach(window.clearTimeout);
  }, [owner]);
  const step = waited.owner === owner ? waited.step : 0;
  const current = seat.current;
  if (!current.open) {
    if (ready || step === 2) current.open = true;
    else if (!current.held && step === 1 && anythingIn(now)) current.held = now;
  }
  return current.open ? now : current.held;
}

/**
 * Faces or pills, settled when the row appears. One tile more or less used to
 * turn the whole row from the one into the other while someone looked at it,
 * which moved every tile and the feed below. The count decides again while the
 * page is out of sight, and for another `place` (account, screen width).
 */
export function useSteadyLook(place: string): (faces: boolean) => boolean {
  const held = useRef<{ place: string; faces: boolean } | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const settle = () => {
      if (document.visibilityState !== 'hidden') return;
      held.current = null;
      redraw();
    };
    document.addEventListener('visibilitychange', settle);
    return () => document.removeEventListener('visibilitychange', settle);
  }, []);
  return faces => {
    if (held.current?.place !== place) held.current = { place, faces };
    return held.current.faces;
  };
}
