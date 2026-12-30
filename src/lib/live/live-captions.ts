/**
 * Subtitles over a live.
 *
 * The server hears the live and translates each line for the languages being
 * read, so this only asks for one and shows what arrives. Nothing is heard
 * until somebody joins with a language.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { CAPTION_SOURCE_LANGUAGE } from '@/lib/stage-captions';

const JOIN = 'stream.captions.join';
const LEAVE = 'stream.captions.leave';
const LINE = 'stream.captions.line';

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

// Which lives can be subtitled. The words know (they hold the connection) and
// the button, in another part of the player, only draws when the answer is yes.
const offered = new Set<string>();
const listeners = new Set<() => void>();

export function setLiveCaptionsOffered(streamId: string, yes: boolean) {
  if (offered.has(streamId) === yes) return;
  if (yes) offered.add(streamId);
  else offered.delete(streamId);
  listeners.forEach((listener) => listener());
}

export function useLiveCaptionsOffered(streamId: string | undefined): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    () => !!streamId && offered.has(streamId),
    () => false,
  );
}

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
export function useLiveCaptionLine(streamId: string, wanted: boolean, language: string | null, behind: () => number): LiveCaptionLine | null {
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
      const later = (run: () => void, ms: number) => {
        const timer = setTimeout(() => { waiting.delete(timer); run(); }, ms);
        waiting.add(timer);
      };
      const ask = () => {
        socket.emit(JOIN, { streamId, ...(show ? { language: reading } : {}) }, (answer?: { ok?: boolean }) => {
          if (!over) setLiveCaptionsOffered(streamId, answer?.ok === true);
        });
      };
      const heard = (raw: unknown) => {
        const next = readLiveCaption(raw, streamId, reading);
        const late = behind();
        if (!next || late > LONGEST_DELAY_SEC) return;
        // Words and picture together, also for someone watching a little behind.
        later(() => {
          setLine(next);
          clearTimeout(expiry);
          expiry = setTimeout(() => setLine(null), next.final ? FINAL_MS : INTERIM_MS);
        }, Math.max(0, late) * 1000);
      };
      socket.on('connect', ask);
      if (show) socket.on(LINE, heard);
      if (socket.connected) ask();
      stop = () => {
        socket.off('connect', ask);
        socket.off(LINE, heard);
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
  }, [streamId, show, reading, behind]);

  useEffect(() => () => setLiveCaptionsOffered(streamId, false), [streamId]);
  return line;
}
