/**
 * The light copy of a live, for weak connections
 * ==============================================
 * A self-hosted live goes out at the broadcaster's own quality, one
 * rendition, often 1080p60 at about 10 Mbps. A phone on 4G cannot keep up
 * with that and stops to buffer every few seconds.
 *
 * The ingest can make `{playbackId}-lo`: the same broadcast at about 480p30
 * and 1 Mbps, with AAC audio so every player can take it. It is a real
 * encode on a shared box, so it only runs while a viewer asks for it (POST
 * /api/live/light, again every 20 seconds while in use) and at most a couple
 * at a time. A player therefore never waits on it: it keeps playing the full
 * stream, asks for the light copy, and swaps over once its playlist answers.
 *
 * When to swap: on mobile data or the browser's Data Saver, or after two
 * stalls within 30 seconds. The viewer can always pick the full stream
 * ("Lighter video" off) or ask for the light one themselves.
 *
 * The app does the same in libs/liveLightCopy.ts.
 */

import { API_ORIGIN } from '@/lib/api/api-origin';
import { getLiteMode } from '@/hooks/use-connection-quality';
import { isLightCopyHlsUrl } from '@/lib/live-ingest';

const LIGHT_SUFFIX = '-lo';
/** How often a player using the light copy asks for it again. */
const ASK_EVERY_MS = 20_000;
/** How long a player waits for the copy to come up before giving up on it. */
const READY_WAIT_MS = 30_000;
const READY_POLL_MS = 2_000;
/** Two stalls this close together mean the connection cannot carry the stream. */
export const STALL_WINDOW_MS = 30_000;
export const STALLS_TO_SWITCH = 2;

export type LightChoice = 'auto' | 'light' | 'source';

/**
 * The viewer's own pick, for this visit. Not stored: a viewer who wanted the
 * full stream on a good evening at home should still get the light one on the
 * train tomorrow.
 */
let choice: LightChoice = 'auto';
const choiceListeners = new Set<(c: LightChoice) => void>();

export function lightChoice(): LightChoice {
  return choice;
}

export function setLightChoice(next: LightChoice): void {
  if (next === choice) return;
  choice = next;
  choiceListeners.forEach((listener) => listener(next));
}

export function onLightChoice(listener: (c: LightChoice) => void): () => void {
  choiceListeners.add(listener);
  return () => choiceListeners.delete(listener);
}

/** True for a URL on the light copy. */
export const isLightCopyUrl = isLightCopyHlsUrl;

/**
 * The light copy's playlist for a self-hosted HLS URL (the original or its
 * AAC copy), or undefined for anything else.
 */
export function lightCopyUrlFor(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (isLightCopyUrl(url)) return url;
  try {
    const parsed = new URL(url);
    const [segment, ...rest] = parsed.pathname.split('/').filter(Boolean);
    if (!segment || rest.length === 0) return undefined;
    const id = segment.endsWith('-aac') ? segment.slice(0, -4) : segment;
    if (!/^(?:e-)?[0-9a-f]{16,48}$/.test(id)) return undefined;
    return `${parsed.origin}/${id}${LIGHT_SUFFIX}/index.m3u8`;
  } catch {
    return undefined;
  }
}

function playbackIdOfLightUrl(url: string): string | null {
  const match = /\/([^/]+)-lo\/[^/]+\.m3u8/.exec(url);
  return match?.[1] ?? null;
}

/** Whether this connection is one the full stream is likely to choke on. */
export function onWeakConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  try {
    if (getLiteMode()) return true;
    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (!conn) return false;
    if (conn.saveData) return true;
    if (conn.type === 'cellular') return true;
    if (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g') return true;
    // Chrome's own estimate, in Mbps; the full stream needs several.
    return typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 3;
  } catch {
    return false;
  }
}

/** Tell the server a viewer wants the light copy. Fire and forget. */
export function askForLightCopy(playbackId: string): void {
  try {
    void fetch(`${API_ORIGIN}/api/live/light`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playbackId }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* A hint only. */
  }
}

/**
 * Ask for the light copy and wait until its playlist answers, polling it.
 * Resolves true once it is ready, false when it did not come up in time (the
 * box is at its limit, or the broadcast ended) or the wait was cancelled.
 */
export async function waitForLightCopy(url: string, signal: AbortSignal): Promise<boolean> {
  const playbackId = playbackIdOfLightUrl(url);
  if (!playbackId) return false;
  askForLightCopy(playbackId);
  const deadline = Date.now() + READY_WAIT_MS;
  while (!signal.aborted && Date.now() < deadline) {
    try {
      const response = await fetch(url, { cache: 'no-store', signal });
      if (response.ok) {
        const text = await response.text();
        if (text.includes('#EXTM3U')) return true;
      }
    } catch {
      if (signal.aborted) return false;
    }
    await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
  }
  return false;
}

/** Keep asking for the light copy while a player is on it. Returns the stop. */
export function keepLightCopy(url: string): () => void {
  const playbackId = playbackIdOfLightUrl(url);
  if (!playbackId) return () => undefined;
  askForLightCopy(playbackId);
  const timer = setInterval(() => askForLightCopy(playbackId), ASK_EVERY_MS);
  return () => clearInterval(timer);
}

/**
 * Counts stalls (a playing video that stops to buffer) and says when there
 * were enough of them, close enough together, to move to the light copy.
 */
export function stallCounter(now: () => number = Date.now) {
  let stalls: number[] = [];
  return {
    /** Record one stall; true when it makes enough within the window. */
    note(): boolean {
      const t = now();
      stalls = stalls.filter((at) => t - at < STALL_WINDOW_MS);
      stalls.push(t);
      return stalls.length >= STALLS_TO_SWITCH;
    },
    reset() {
      stalls = [];
    },
  };
}
