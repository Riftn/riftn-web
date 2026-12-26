/**
 * Two lives at once
 * =================
 * The second live rides in the address of the first (`?with=<stream id>`), so
 * a refresh, Back and a shared link all keep both.
 *
 * The page that is already playing hands over what it has, so its picture and
 * its sound carry on into the two-up room, and back out of it.
 */
import type { NavigateFunction } from 'react-router-dom';
import type { LiveStream } from '@/types/feed.types';

const STREAM_ID = /^[a-f\d]{24}$/i;
const PARAM = 'with';
/** How long a seat is held while the next player joins its own. */
const SEAT_OVERLAP_MS = 5000;
/** A handover nobody picked up by now belongs to a page that never opened. */
const ENTRY_MS = 6000;

export interface DuoEntry {
  streamId: string;
  /** Where the picture was on screen, so it shrinks from there. */
  rect?: { x: number; y: number; w: number; h: number };
  poster?: string;
  muted: boolean;
}

export function duoPartnerOf(search: string): string | null {
  const id = new URLSearchParams(search).get(PARAM);
  return id && STREAM_ID.test(id) ? id : null;
}

export function searchWithDuo(search: string, partner: string | null): string {
  const params = new URLSearchParams(search);
  if (partner) params.set(PARAM, partner);
  else params.delete(PARAM);
  const next = params.toString();
  return next ? `?${next}` : '';
}

/** Taken before a player leaves, so a creator never sees a leave and a join. */
export function holdLiveSeat(streamId: string | undefined): void {
  if (!streamId) return;
  void import('@/lib/api/dehub/stream-presence').then(({ joinStreamPresence }) => {
    const seat = joinStreamPresence(streamId);
    setTimeout(() => seat.leave(), SEAT_OVERLAP_MS);
  }).catch(() => undefined);
}

let giver: { streamId: string; give: () => Omit<DuoEntry, 'streamId'> } | null = null;
let entry: (DuoEntry & { at: number }) | null = null;

/** The live's own page says how to hand its player over. Returns the way to take that back. */
export function offerDuoHandover(streamId: string, give: () => Omit<DuoEntry, 'streamId'>): () => void {
  const mine = { streamId, give };
  giver = mine;
  return () => { if (giver === mine) giver = null; };
}

export function takeDuoEntry(streamId: string | undefined): DuoEntry | null {
  if (!entry || entry.streamId !== streamId || Date.now() - entry.at > ENTRY_MS) return null;
  return entry;
}

/** Fetched while the picker is open, so the room is there the moment a live is picked. */
export const warmDuoRoom = () => import('@/components/app/live/duo/LiveDuo');

/** Open `partner` next to the live on screen now. */
export async function openDuo(navigate: NavigateFunction, partner: string): Promise<void> {
  await warmDuoRoom().catch(() => undefined);
  const { pathname, search, hash } = window.location;
  if (giver) {
    holdLiveSeat(giver.streamId);
    entry = { streamId: giver.streamId, ...giver.give(), at: Date.now() };
  }
  navigate({ pathname, search: searchWithDuo(search, partner), hash }, { state: { ...(window.history.state?.usr ?? {}), duoPushed: true } });
}

/** A live anyone may open. A paid, private, subscriber or mature one keeps its own page and its door. */
export function canPairLive(stream: LiveStream): boolean {
  return !!stream.streamId && stream.isLive && !stream.externalHls && !stream.privateLive && !stream.isPPV && !stream.isLocked &&
    !stream.subscriberPlans?.length && (!stream.contentRating || stream.contentRating === 'safe') &&
    !!(stream.playbackUrls?.length || stream.playbackUrl);
}
