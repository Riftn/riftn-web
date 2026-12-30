/**
 * Live clips: a viewer's Clip button and the streamer's auto highlights.
 *
 * Everything goes through the live-clips edge function, which grabs the live
 * window or points at the replay, has the worker cut a vertical MP4, and keeps
 * the row. Posting is the one step that happens here: the finished file is
 * minted as a Short by whoever pressed Post, exactly as the composer would,
 * then reported back so the clip page can link to it.
 */
import { supabase } from '@/integrations/supabase/client';
import { ensureFreshToken } from '@/lib/api/dehub/core';
import { mintPost } from '@/lib/api/dehub/content';

export type LiveClipStatus = 'capturing' | 'draft' | 'rendering' | 'ready' | 'posted' | 'dismissed' | 'failed';

export interface LiveClip {
  id: string;
  shortId: number;
  kind: 'viewer' | 'highlight';
  status: LiveClipStatus;
  streamTokenId: number;
  streamTitle: string;
  streamerAddress: string;
  streamerUsername: string | null;
  clipperAddress: string | null;
  clipperUsername: string | null;
  sourceKind: 'live' | 'replay';
  sourceUrl: string | null;
  windowStart: number;
  windowEnd: number;
  broadcastOffset: number | null;
  start: number | null;
  end: number | null;
  title: string;
  score: number | null;
  reason: string | null;
  error: string | null;
  videoUrl: string | null;
  posterUrl: string | null;
  cardUrl: string | null;
  durationSeconds: number | null;
  postTokenId: number | null;
  postedAt: string | null;
  createdAt: string;
}

export const CLIP_MIN_S = 3;
export const CLIP_MAX_S = 60;

/** No single request may hang the sheet: one that has not answered by now counts as dropped. */
export const CLIP_REQUEST_TIMEOUT_MS = 20_000;
/**
 * How long the sheet waits on the grab and on the cut before it offers Retry.
 * On a busy server a full minute has taken almost five to cut, and the clip
 * still arrives after that: giving up sooner called a finished clip failed.
 */
export const CLIP_WAIT_MS: Partial<Record<LiveClipStatus, number>> = { capturing: 45_000, rendering: 600_000 };

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Clip request timed out')), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function call<T>(body: Record<string, unknown>, signedIn: boolean): Promise<T> {
  const headers: Record<string, string> = {};
  if (signedIn) headers['x-dehub-token'] = await ensureFreshToken();
  const { data, error } = await withTimeout(supabase.functions.invoke('live-clips', { body, headers }), CLIP_REQUEST_TIMEOUT_MS);
  if (data?.error) throw new Error(data.error);
  if (error) {
    // A non-2xx answer carries the reason in its body; FunctionsHttpError hides it.
    const context = (error as { context?: Response }).context;
    const reason = context && typeof context.json === 'function' ? await context.json().catch(() => null) : null;
    throw new Error(reason?.error || error.message || 'Clip request failed');
  }
  return data as T;
}

/** Where the viewer is: seconds into a replay, or seconds behind a live they have rewound. */
export interface ClipMoment { at?: number; behind?: number }

/** Start a clip: grabs the minute of a live the viewer just saw, or opens the replay around `at`. */
export async function captureLiveClip(tokenId: string | number, moment: ClipMoment = {}): Promise<LiveClip> {
  return (await call<{ clip: LiveClip }>({ action: 'capture', tokenId: String(tokenId), ...moment }, true)).clip;
}

export async function getLiveClip(id: string): Promise<LiveClip> {
  return (await call<{ clip: LiveClip }>({ action: 'get', id }, false)).clip;
}

/** A stream's clips. The streamer also gets drafts and highlights; a clipper their own. */
export async function listLiveClips(tokenId: string | number, signedIn: boolean): Promise<LiveClip[]> {
  return (await call<{ clips: LiveClip[] }>({ action: 'list', tokenId: String(tokenId) }, signedIn)).clips ?? [];
}

/** A dropped connection (flaky network), not an answer from the server. */
function isNetworkError(e: unknown): boolean {
  const msg = String((e as Error)?.message || e);
  return /failed to send a request|failed to fetch|network ?error|load failed|timed? ?out/i.test(msg);
}

export async function renderLiveClip(id: string, start: number, end: number, title: string): Promise<LiveClip> {
  try {
    return (await call<{ clip: LiveClip }>({ action: 'render', id, start, end, title }, true)).clip;
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    // The request may have reached the server before the line dropped: if the
    // clip is already cutting (or cut), carry on from there; otherwise ask once more.
    await new Promise((r) => setTimeout(r, 1500));
    const clip = await getLiveClip(id).catch(() => null);
    if (clip && clip.status !== 'draft') return clip;
    return (await call<{ clip: LiveClip }>({ action: 'render', id, start, end, title }, true)).clip;
  }
}

/**
 * Retry on a cut that ran out of time. One the server gave up on (its worker
 * restarted, say) starts again; one still running says so and is waited for.
 */
export async function resumeLiveClip(id: string, start: number, end: number, title: string): Promise<LiveClip> {
  try {
    return await renderLiveClip(id, start, end, title);
  } catch (e) {
    const clip = await getLiveClip(id).catch(() => null);
    if (!clip || clip.status === 'draft') throw e;
    return clip;
  }
}

export async function dismissLiveClip(id: string): Promise<void> {
  await call({ action: 'dismiss', id }, true);
}

/** The streamer's Studio asks this every minute on air, and once after the replay lands. */
export async function detectHighlights(tokenId: string | number): Promise<number> {
  return (await call<{ created?: number }>({ action: 'highlights', tokenId: String(tokenId) }, true)).created ?? 0;
}

/** Poll a clip until it leaves `waiting`, or give up after `timeoutMs`. */
export async function waitForClip(
  id: string,
  waiting: LiveClipStatus,
  { timeoutMs = 180_000, everyMs = 2_000, signal }: { timeoutMs?: number; everyMs?: number; signal?: AbortSignal } = {},
): Promise<LiveClip> {
  const until = Date.now() + timeoutMs;
  let misses = 0;
  for (;;) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    let clip: LiveClip;
    try {
      clip = await getLiveClip(id);
      misses = 0;
    } catch (e) {
      // One dropped check shouldn't end the clip: the server keeps cutting.
      if (!isNetworkError(e) || ++misses > 6 || Date.now() > until) throw e;
      await new Promise((r) => setTimeout(r, everyMs * misses));
      continue;
    }
    if (clip.status !== waiting) return clip;
    if (Date.now() > until) throw new Error('This is taking longer than usual. Try again in a minute.');
    await new Promise((r) => setTimeout(r, everyMs));
  }
}

export function liveClipLink(clip: Pick<LiveClip, 'shortId'>): string {
  return `https://riftn.com/app/clip/${clip.shortId}`;
}

/** The Short's caption: the clipper's title, then who it came from and the clip page. */
export function liveClipCaption(clip: LiveClip): string {
  const streamer = clip.streamerUsername ? `@${clip.streamerUsername}` : 'this stream';
  const credit = clip.kind === 'viewer' && clip.clipperUsername && clip.clipperAddress !== clip.streamerAddress
    ? `Clipped from ${streamer}'s live by @${clip.clipperUsername}`
    : `Clipped from ${streamer}'s live`;
  return `${credit}\n${liveClipLink(clip)}`;
}

async function fileFrom(url: string, name: string, type: string): Promise<File> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load the clip');
  return new File([await res.blob()], name, { type });
}

/**
 * Mint the rendered clip as a Short from `wallet`, then tell the function
 * which post it became. Safe to repeat: the clip id is the idempotency key, so
 * a retry returns the post already made.
 */
export async function postLiveClip(clip: LiveClip, wallet: string, chainId = 8453): Promise<LiveClip> {
  if (clip.status === 'posted') return clip;
  if (!clip.videoUrl) throw new Error('The clip is not ready yet');
  const [video, poster] = await Promise.all([
    fileFrom(clip.videoUrl, `clip-${clip.shortId}.mp4`, 'video/mp4'),
    clip.posterUrl ? fileFrom(clip.posterUrl, 'thumbnail.jpg', 'image/jpeg') : Promise.resolve(undefined),
  ]);
  const res = await mintPost({
    name: (clip.title || clip.streamTitle || 'Live clip').slice(0, 100),
    description: liveClipCaption(clip),
    postType: 'video',
    chainId,
    category: ['General'],
    minterAddress: wallet,
    mintOptOut: true,
    files: [video],
    thumbnail: poster,
    idempotencyKey: `live-clip-${clip.id}`,
  });
  if (!res?.createdTokenId) throw new Error('The Short was not created');
  return (await call<{ clip: LiveClip }>({ action: 'posted', id: clip.id, postTokenId: String(res.createdTokenId) }, true)).clip;
}
