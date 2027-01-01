/**
 * Subtitles over a live.
 *
 * The server hears the live and translates each line for the languages being
 * read, so this only asks for one and shows what arrives. The viewer pays in
 * Tokens first: without paid time left the server answers with the price and
 * hears nothing.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { apiCall, ensureFreshToken } from '@/lib/api/dehub/core';
import { CAPTION_SOURCE_LANGUAGE } from '@/lib/stage-captions';

const JOIN = 'stream.captions.join';
const LEAVE = 'stream.captions.leave';
const LINE = 'stream.captions.line';
const OVER = 'stream.captions.over';

/** How long a finished line stays, and an unfinished one nobody adds to. */
const FINAL_MS = 7000;
const INTERIM_MS = 4000;
/** Further back than this the words are gone, so none are shown. */
const LONGEST_DELAY_SEC = 90;

export interface LiveCaptionLine {
  id: string;
  text: string;
  final: boolean;
}

/** A line from the wire, or null when it is not one of this live in this language. */
export function readLiveCaption(raw: unknown, streamId: string, language: string): LiveCaptionLine | null {
  const line = raw as Record<string, unknown> | null;
  if (!line || line.streamId !== streamId || line.language !== language) return null;
  const text = typeof line.text === 'string' ? line.text.trim() : '';
  if (!text || typeof line.id !== 'string') return null;
  return { id: line.id, text: text.slice(0, 500), final: line.final === true };
}

/** What the server says about subtitles on one live, for this viewer. */
export interface LiveCaptionsOffer {
  /** Paid seconds left when it was asked. */
  leftSec: number;
  price: { tokens: number; minutes: number };
  /** Words are coming in. */
  on: boolean;
  /** Every place is taken right now. */
  busy: boolean;
}

/** The answer, or null for a live without subtitles or a server that cannot sell them yet. */
export function readOffer(raw: unknown): LiveCaptionsOffer | null {
  const answer = raw as Record<string, any> | null | undefined;
  const tokens = Number(answer?.price?.tokens);
  const minutes = Number(answer?.price?.minutes);
  if (answer?.ok !== true || !(tokens > 0) || !(minutes > 0)) return null;
  return { leftSec: Math.max(0, Number(answer.leftSec) || 0), price: { tokens, minutes }, on: answer.on === true, busy: answer.busy === true };
}

// Which lives can be subtitled. The words know (they hold the connection) and
// the button, in another part of the player, only draws when there is an offer.
const offers = new Map<string, LiveCaptionsOffer>();
const listeners = new Set<() => void>();
const askers = new Map<string, () => void>();

function setOffer(streamId: string, offer: LiveCaptionsOffer | null) {
  if (offer) offers.set(streamId, offer);
  else if (!offers.delete(streamId)) return;
  listeners.forEach((listener) => listener());
}

/** Ask the server again: after a payment, or to see how much time is left. */
export const askLiveCaptions = (streamId: string) => askers.get(streamId)?.();

export function useLiveCaptionsOffer(streamId: string | undefined): LiveCaptionsOffer | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    () => (streamId && offers.get(streamId)) || null,
    () => null,
  );
}

/** Buy one lot of minutes. The same `key` never pays twice. */
export const payLiveCaptions = (input: { streamId: string; tokens: number; key: string }): Promise<{ leftSec: number }> =>
  apiCall('/api/live-captions/pay', { method: 'POST', body: input, requiresAuth: true });

/** Nobody reads a tab in the background, and listening is paid by the minute. */
function useTabVisible(): boolean {
  return useSyncExternalStore(
    (listener) => {
      document.addEventListener('visibilitychange', listener);
      return () => document.removeEventListener('visibilitychange', listener);
    },
    () => document.visibilityState !== 'hidden',
    () => true,
  );
}

/** The line to show now. `behind` is how far behind live the picture is, in seconds. */
export function useLiveCaptionLine(streamId: string, wanted: boolean, language: string | null, behind: () => number, onOver: () => void): LiveCaptionLine | null {
  // Another account has its own paid time.
  const { walletAddress } = useAuth();
  const [line, setLine] = useState<LiveCaptionLine | null>(null);
  const visible = useTabVisible();
  const show = wanted && visible;
  const reading = language ?? CAPTION_SOURCE_LANGUAGE;

  useEffect(() => {
    let over = false;
    let stop = () => {};
    void import('@/lib/api/dehub/stream-presence').then(({ acquireStreamSocket, releaseStreamSocket }) => {
      if (over) return;
      const conn = acquireStreamSocket();
      const { socket } = conn;
      const waiting = new Set<ReturnType<typeof setTimeout>>();
      let expiry: ReturnType<typeof setTimeout> | undefined;
      // Catching up to live can make a newer caption due before an older one.
      let received = 0;
      let displayed = 0;
      const later = (run: () => void, ms: number) => {
        const timer = setTimeout(() => { waiting.delete(timer); run(); }, ms);
        waiting.add(timer);
      };
      const ask = async () => {
        // The connection may be older than the sign-in, which lasts minutes.
        const token = walletAddress ? await ensureFreshToken().catch(() => undefined) : undefined;
        if (over) return;
        socket.emit(JOIN, { streamId, pay: true, ...(token ? { token } : {}), ...(show ? { language: reading } : {}) }, (answer?: unknown) => {
          if (!over) setOffer(streamId, readOffer(answer));
        });
      };
      const ranOut = (raw: unknown) => {
        if ((raw as { streamId?: string } | null)?.streamId !== streamId) return;
        const offer = offers.get(streamId);
        if (offer) setOffer(streamId, { ...offer, leftSec: 0, on: false });
        onOver();
      };
      const heard = (raw: unknown) => {
        const next = readLiveCaption(raw, streamId, reading);
        const late = behind();
        if (!next || late > LONGEST_DELAY_SEC) return;
        const order = ++received;
        // Words and picture together, also for someone watching a little behind.
        later(() => {
          if (order <= displayed) return;
          displayed = order;
          setLine(next);
          clearTimeout(expiry);
          expiry = setTimeout(() => setLine(null), next.final ? FINAL_MS : INTERIM_MS);
        }, Math.max(0, late) * 1000);
      };
      socket.on('connect', ask);
      if (show) {
        socket.on(LINE, heard);
        socket.on(OVER, ranOut);
      }
      const askAgain = () => { void ask(); };
      askers.set(streamId, askAgain);
      if (socket.connected) void ask();
      stop = () => {
        socket.off('connect', ask);
        socket.off(LINE, heard);
        socket.off(OVER, ranOut);
        if (askers.get(streamId) === askAgain) askers.delete(streamId);
        if (show) socket.emit(LEAVE, { streamId });
        waiting.forEach(clearTimeout);
        clearTimeout(expiry);
        releaseStreamSocket(conn);
      };
    });
    return () => {
      over = true;
      stop();
      setLine(null);
    };
  }, [streamId, show, reading, behind, onOver, walletAddress]);

  useEffect(() => () => setOffer(streamId, null), [streamId]);
  return line;
}
