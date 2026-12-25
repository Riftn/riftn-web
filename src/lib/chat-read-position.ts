/**
 * Telegram-style "where you left off" for chats.
 *
 * The server keeps one spot per chat: the newest line that has been on your
 * screen. Opening a chat lands on the first line after it, under an
 * "Unread messages" line, instead of at the newest message.
 */
import type { UnreadAnchor } from './chat-unread-anchor';

export interface ReadSpot {
  messageId: string;
  /** The line's own time (ISO). */
  at: string;
}

export interface ReadLine {
  id: string;
  own: boolean;
  /** The line's own time (ISO or ms). */
  at: string | number | null | undefined;
  /** Deleted, unopenable or still-sending lines: no row to land on, never counted. */
  skip?: boolean;
}

export type ReadAnchorResult =
  | { kind: 'none' }
  /** The spot is older than every loaded line and there is more history: load it first. */
  | { kind: 'older' }
  | { kind: 'anchor'; anchor: UnreadAnchor };

const ms = (at: ReadLine['at']): number => {
  if (typeof at === 'number') return at;
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) ? t : NaN;
};

/**
 * @param lines oldest first
 * @param hasOlder there is history above the loaded lines
 */
export function anchorFromReadSpot(lines: ReadLine[], spot: ReadSpot, hasOlder: boolean): ReadAnchorResult {
  if (!lines.length) return { kind: 'none' };
  let index = lines.findIndex((l) => l.id === spot.messageId);
  if (index === -1) {
    const spotMs = ms(spot.at);
    if (!Number.isFinite(spotMs)) return { kind: 'none' };
    const oldest = ms(lines[0].at);
    if (Number.isFinite(oldest) && spotMs < oldest) {
      if (hasOlder) return { kind: 'older' };
      index = -1;
    } else {
      // The line itself is gone (deleted): everything up to its time was read.
      index = -1;
      for (let i = 0; i < lines.length; i++) {
        const t = ms(lines[i].at);
        if (Number.isFinite(t) && t <= spotMs) index = i;
      }
    }
  }
  let after = lines.slice(index + 1);
  // "Mark unread from here": land on that exact line, even your own.
  if (isMarkedSpot(spot)) {
    const marked = after.filter((l) => !l.skip);
    if (!marked.length) return { kind: 'none' };
    return { kind: 'anchor', anchor: { id: marked[0].id, ids: marked.map((l) => l.id), count: marked.length } };
  }
  // Writing in the chat means you were at the bottom of it.
  let lastOwn = -1;
  after.forEach((l, i) => { if (l.own && !l.skip) lastOwn = i; });
  if (lastOwn >= 0) after = after.slice(lastOwn + 1);
  const theirs = after.filter((l) => !l.own && !l.skip);
  if (!theirs.length) return { kind: 'none' };
  return { kind: 'anchor', anchor: { id: theirs[0].id, ids: theirs.map((l) => l.id), count: theirs.length } };
}

/**
 * The newest line whose top has come on screen in a scrolling chat. Asked on
 * every frame of a scroll, so it halves its way there: lines are drawn in
 * order, and a long way back there are hundreds of newer ones to pass.
 */
export function newestLineOnScreen(
  container: HTMLElement,
  idsNewestFirst: string[],
  elementFor: (id: string) => HTMLElement | null | undefined,
): string | null {
  const box = container.getBoundingClientRect();
  // A chat taller than the window (inside a scrolling page) only counts the
  // part that is actually on screen.
  const top = Math.max(box.top, 0);
  const bottom = Math.min(box.bottom, typeof window !== 'undefined' ? window.innerHeight : box.bottom);
  let found: { id: string; bottom: number } | null = null;
  let low = 0;
  let high = idsNewestFirst.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    // A line that isn't drawn says nothing: ask the next older one.
    let at = middle;
    let rect: DOMRect | undefined;
    for (; at < high; at += 1) {
      rect = elementFor(idsNewestFirst[at])?.getBoundingClientRect();
      if (rect && (rect.height !== 0 || rect.width !== 0)) break;
      rect = undefined;
    }
    if (rect && rect.top >= bottom - 12) {
      low = at + 1;
    } else {
      if (rect) found = { id: idsNewestFirst[at], bottom: rect.bottom };
      high = middle;
    }
  }
  return found && found.bottom > top ? found.id : null;
}

/** True when `a` is a later spot than `b` (or `b` is missing). */
export function isLaterSpot(a: ReadSpot, b: ReadSpot | null | undefined): boolean {
  if (!b) return true;
  if (a.messageId === b.messageId) return false;
  const x = ms(a.at);
  const y = ms(b.at);
  if (!Number.isFinite(x)) return false;
  if (!Number.isFinite(y)) return true;
  return x >= y;
}

/** Read spots saved by "Mark unread from here" point just before a line. */
const MARKED_PREFIX = 'before-';

export function isMarkedSpot(spot: ReadSpot | null | undefined): boolean {
  return !!spot?.messageId?.startsWith(MARKED_PREFIX);
}

/** The read spot "Mark unread from here" saves for a line (the server stores the same). */
export function spotBefore(line: { id: string; at: ReadLine['at'] }): ReadSpot | null {
  const t = ms(line.at);
  if (!Number.isFinite(t) || !line.id) return null;
  return { messageId: `${MARKED_PREFIX}${line.id}`.slice(0, 64), at: new Date(t - 1).toISOString() };
}

/** How many lines the chat shows as unread from this one on (at least 1). */
export function countFromLine(lines: ReadLine[], id: string): number {
  const index = lines.findIndex((l) => l.id === id);
  if (index === -1) return 1;
  return Math.max(1, lines.slice(index).filter((l) => !l.skip).length);
}
