/**
 * HLS, made ready while WebRTC is still trying
 * ============================================
 * A live opens over WebRTC first and drops to HLS when that does not work:
 * a network that blocks UDP, a stream WebRTC cannot carry, an encoder that
 * sends a keyframe only every eight seconds. The drop used to start HLS from
 * nothing: download hls.js, fetch two playlists, fetch the first piece of
 * video. That was one to two seconds of spinner on top of however long
 * WebRTC took to give up.
 *
 * So the player is built the moment WebRTC starts. With no <video> attached
 * hls.js loads the playlists and (`startFragPrefetch`, unless the caller turns
 * it off) the first piece of video, then waits. If WebRTC shows a picture the standby is thrown away; if
 * not, attaching the element plays from what is already here.
 *
 * It also answers a question WebRTC cannot: how far apart this stream's
 * keyframes are. A WebRTC viewer can only start on a keyframe and cannot ask
 * an RTMP encoder for one, so on a stream with long gaps the wait for a
 * picture is the gap itself. HLS has the last whole segment ready, so it wins.
 */

import type Hls from 'hls.js';
import type { HlsConfig } from 'hls.js';
import { isAacCopyUrl, isBigEventPlayback, isLightCopyHlsUrl, liveSourceFromHlsUrl } from '@/lib/live-ingest';
import { peekLiveSession } from '@/lib/live-handoff';
import { watchTracks } from './early-picture';
import { startOnKeyframe } from './keyframe-start';
import { withPiecesAhead } from './pieces-ahead';

type HlsCtor = typeof Hls;

export interface LiveHlsStandby {
  hls: Hls;
  Hls: HlsCtor;
}

export function hasWarmFragment(url: string | undefined): boolean {
  return !!url && entries.get(url)?.fragmentReady === true;
}

interface Entry {
  fragmentReady: boolean;
  ready: Promise<LiveHlsStandby | null>;
  /** Longest segment the playlist allows, in seconds, once it is known. */
  targetDuration: number | null;
  listeners: Set<(seconds: number) => void>;
  dropped: boolean;
  timer: ReturnType<typeof setTimeout>;
  /** Stops the standby's own listeners once a player owns the instance. */
  release: () => void;
}

/**
 * How far behind the newest video a live plays, in seconds.
 *
 * The server's own figure for a low-latency playlist is half a second, and
 * hls.js followed it: half a second of video in hand, on a stream of up to
 * 10 Mbit/s in a single quality. Any hiccup longer than that, on the viewer's
 * line or the streamer's, froze the picture, and the catch-up speed then
 * spent whatever the freeze had put in hand. Three seconds is where the
 * low-latency modes of the big live sites sit, and it rides out the hiccups.
 */
export const LIVE_BEHIND_SEC = 3;

/** hls.js settings for a live, shared by the standby and the player. */
export const LIVE_HLS_CONFIG = { enableWorker: true, lowLatencyMode: true, backBufferLength: 60, liveSyncDuration: LIVE_BEHIND_SEC } as const;

/** Every hls.js a live plays through: opens on a keyframe, and is quick after a jump. */
export function createLiveHls(HlsClass: HlsCtor, config: Partial<HlsConfig>): Hls {
  const hls = new HlsClass(withPiecesAhead(HlsClass, startOnKeyframe(HlsClass, config)));
  watchTracks(hls, HlsClass.Events);
  return hls;
}

/** Safari and iOS play these themselves; everything else goes through hls.js. */
export const playsNativeHls = (video: HTMLVideoElement, url: string | undefined) =>
  (liveSourceFromHlsUrl(url)?.provider !== 'mediamtx' || isAacCopyUrl(url) || isLightCopyHlsUrl(url)) &&
  !!video.canPlayType('application/vnd.apple.mpegurl');

/**
 * Start the on-demand AAC copy while Safari waits for WebRTC. Its native
 * player loads its own playlist when it takes over.
 */
export function warmNativeLiveHls(url: string | undefined): (() => void) | undefined {
  if (!url || !isAacCopyUrl(url) || liveSourceFromHlsUrl(url)?.provider !== 'mediamtx') return;
  const controller = new AbortController();
  void fetch(url, { signal: controller.signal })
    .then((response) => response.text())
    .catch(() => { /* Native playback will retry the playlist on takeover. */ });
  return () => controller.abort();
}

/** A standby nobody takes is closed: it is a rolling download while it lives. */
const UNCLAIMED_MS = 12_000;

const entries = new Map<string, Entry>();

function close(url: string, entry: Entry) {
  entry.dropped = true;
  clearTimeout(entry.timer);
  if (entries.get(url) === entry) entries.delete(url);
  void entry.ready.then((standby) => {
    try {
      standby?.hls.destroy();
    } catch {
      /* Already destroyed. */
    }
  });
}

/**
 * Start loading a live's HLS in the background. Safe to call again for the
 * same URL. `onTargetDuration` hears the playlist's segment length as soon as
 * the first playlist is in (at once, when it already is).
 */
export function warmLiveHls(
  url: string | undefined,
  config: Partial<HlsConfig>,
  onTargetDuration?: (seconds: number) => void,
): void {
  if (!url || typeof window === 'undefined') return;
  const existing = entries.get(url);
  if (existing) {
    // A second caller is the player arriving at a standby started ahead of
    // it: its wait for a taker starts over.
    clearTimeout(existing.timer);
    existing.timer = setTimeout(() => close(url, existing), UNCLAIMED_MS);
    if (onTargetDuration) {
      if (existing.targetDuration != null) onTargetDuration(existing.targetDuration);
      else existing.listeners.add(onTargetDuration);
    }
    return;
  }

  const entry: Entry = {
    fragmentReady: false,
    targetDuration: null,
    listeners: new Set(onTargetDuration ? [onTargetDuration] : []),
    dropped: false,
    timer: setTimeout(() => close(url, entry), UNCLAIMED_MS),
    ready: Promise.resolve(null),
    release: () => undefined,
  };
  entry.ready = (async () => {
    try {
      const { default: HlsClass } = await import('hls.js');
      if (entry.dropped || !HlsClass.isSupported()) return null;
      const hls = createLiveHls(HlsClass, { startFragPrefetch: true, ...config });
      const onLevel = (_: unknown, data: { details?: { targetduration?: number } }) => {
        const seconds = data.details?.targetduration;
        if (entry.targetDuration != null || !seconds || !Number.isFinite(seconds)) return;
        entry.targetDuration = seconds;
        entry.listeners.forEach((listener) => listener(seconds));
        entry.listeners.clear();
      };
      // Nobody is listening for errors yet. One that stops the loading would
      // hand the player an instance that never plays, so it is closed and the
      // player builds its own, with its own retries.
      const onError = (_: unknown, data: { fatal?: boolean }) => {
        if (data.fatal) close(url, entry);
      };
      const onFragment = (_: unknown, data: { frag: { sn: number | string } }) => {
        if (typeof data.frag.sn === 'number') entry.fragmentReady = true;
      };
      hls.on(HlsClass.Events.FRAG_LOADED, onFragment);
      hls.on(HlsClass.Events.LEVEL_LOADED, onLevel);
      hls.on(HlsClass.Events.ERROR, onError);
      entry.release = () => {
        hls.off(HlsClass.Events.FRAG_LOADED, onFragment);
        hls.off(HlsClass.Events.LEVEL_LOADED, onLevel);
        hls.off(HlsClass.Events.ERROR, onError);
      };
      hls.loadSource(url);
      if (entry.dropped) {
        hls.destroy();
        return null;
      }
      return { hls, Hls: HlsClass };
    } catch {
      return null;
    }
  })();
  entries.set(url, entry);
}

/**
 * The standby for this URL, handed over to the caller, who now owns it and
 * must destroy it. Null when there is none (never warmed, or already closed).
 */
export function takeWarmLiveHls(url: string | undefined): Promise<LiveHlsStandby | null> | null {
  if (!url) return null;
  const entry = entries.get(url);
  if (!entry || entry.dropped) return null;
  clearTimeout(entry.timer);
  entry.listeners.clear();
  entries.delete(url);
  return entry.ready.then((standby) => {
    if (entry.dropped) return null;
    entry.release();
    return standby;
  });
}

/** The standby for this URL while it stays one: whoever takes it still gets it. */
export function peekWarmLiveHls(url: string | undefined): Promise<LiveHlsStandby | null> | null {
  const entry = url ? entries.get(url) : undefined;
  return entry && !entry.dropped ? entry.ready : null;
}

/** WebRTC got its picture: the standby is not needed. */
export function dropWarmLiveHls(url: string | undefined): void {
  if (!url) return;
  const entry = entries.get(url);
  if (entry) close(url, entry);
}

/**
 * Keyframes this far apart (seconds) or more: WebRTC would sit on a spinner
 * for up to that long, so the stream opens over HLS. A well set up encoder
 * sends one every two seconds; OBS left on "auto" sends one about every eight.
 */
export const SLOW_KEYFRAME_SEC = 4;

/** What the head start below needs to know about a live. */
interface LiveToWarm {
  isLive?: boolean;
  playbackUrl?: string;
  playbackUrls?: Array<string | undefined>;
  isPPV?: boolean;
  isLocked?: boolean;
  subscriberPlans?: unknown[] | null;
  contentRating?: string;
}

/**
 * Start a live's HLS loading before its player has been drawn.
 *
 * On a link straight to a live the post's answer is in hand well before the
 * page has rendered its way down to the player: half a second on a fast
 * machine, two or three on a busy laptop or a phone. Loading the playlists
 * and the first piece of video in that gap means a stream that plays over HLS
 * (long keyframes, Android, a network that drops WebRTC) has its picture ready
 * when the player appears, and WebRTC knows the keyframe spacing before it
 * starts. The player takes over this same instance; one nobody claims closes
 * itself.
 *
 * Skipped wherever the player would not use it: a stream that is over, paid
 * or gated, a big event (it plays with its own settings), Livepeer, a session
 * handed over by a feed card, and browsers that play HLS themselves.
 */
export function warmLiveStandbyFor(stream: LiveToWarm | null | undefined): void {
  if (!stream?.isLive || typeof document === 'undefined') return;
  if (stream.isPPV || stream.isLocked || stream.subscriberPlans?.length || stream.contentRating === 'mature') return;
  const url = [stream.playbackUrl, ...(stream.playbackUrls || [])].find((u): u is string => !!u && u.includes('.m3u8'));
  const source = liveSourceFromHlsUrl(url);
  if (!url || source?.provider !== 'mediamtx' || isBigEventPlayback(url)) return;
  if (peekLiveSession(source.playbackId)) return;
  if (playsNativeHls(document.createElement('video'), url)) return;
  warmLiveHls(url, LIVE_HLS_CONFIG);
}
