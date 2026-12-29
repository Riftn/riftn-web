import { useSyncExternalStore } from 'react';
/**
 * Video Preferences
 * =================
 * Persists user video playback preferences (speed, loop, volume) in localStorage.
 * All video players read from and write to these shared preferences.
 *
 * Speed is remembered per creator. Set 1.5× on someone who talks slowly and it
 * stays 1.5× for them next time, while everyone else keeps playing at normal
 * speed. A speed picked on one creator's video never follows the viewer onto
 * anyone else's. Players with no creator (TV) share the general rate.
 */

const STORAGE_KEY = 'video-preferences';

interface VideoPreferences {
  playbackRate: number;
  isLooping: boolean;
  volume: number;
  mediaMuted: boolean | null;
  /** Lowercased creator address → the rate chosen while watching them. */
  ratesByCreator: Record<string, number>;
  /**
   * 3 once the stale per-creator speeds are cleared. Blobs before 2 carried
   * one speed everywhere; blobs before 3 still hold creator speeds pinned by
   * the old button, which pinned on every tap.
   */
  rateScope?: number;
  /**
   * 3 = loop is off unless the viewer turned it on, so a short moves on to
   * the next one when it ends. Scope 2 briefly turned loop on for everyone;
   * blobs before 3 go back to off once, and a choice after that is kept.
   */
  loopScope?: number;
}

const RATE_SCOPE = 3;
const LOOP_SCOPE = 3;

const DEFAULTS: VideoPreferences = {
  playbackRate: 1,
  // Off: a short ends and the next one plays. The loop button turns it on.
  isLooping: false,
  volume: 0.8,
  mediaMuted: null,
  ratesByCreator: {},
  rateScope: RATE_SCOPE,
  loopScope: LOOP_SCOPE,
};

let cached: VideoPreferences | null = null;

export function getVideoPreferences(): VideoPreferences {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const stored = JSON.parse(raw);
      const current = stored?.rateScope === RATE_SCOPE;
      cached = {
        ...DEFAULTS,
        ...stored,
        isLooping: stored?.loopScope === LOOP_SCOPE ? stored?.isLooping === true : false,
        loopScope: LOOP_SCOPE,
        // The old speed button pinned every tap on the creator being watched
        // and moved every other video too, so people found whole profiles
        // (often their own) stuck at 2x. Blobs written before this go back to
        // normal speed once, creator speeds included.
        playbackRate: current && stored?.playbackRate > 0 ? stored.playbackRate : DEFAULTS.playbackRate,
        rateScope: RATE_SCOPE,
        // Spread alone would carry through a null/array left by an older blob
        // and every read of it would then throw on lookup.
        ratesByCreator:
          current && stored?.ratesByCreator && !Array.isArray(stored.ratesByCreator) && typeof stored.ratesByCreator === 'object'
            ? stored.ratesByCreator
            : {},
      };
      return cached!;
    }
  } catch {}
  cached = { ...DEFAULTS, ratesByCreator: {} };
  return cached;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSave: VideoPreferences | null = null;
function flushSave() {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  const prefs = pendingSave; pendingSave = null;
  if (!prefs) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {}
  window.dispatchEvent(new CustomEvent('video-prefs-changed', { detail: prefs }));
}
const mediaListeners = new Set<() => void>();
const loopListeners = new Set<() => void>();
function save(prefs: VideoPreferences) {
  const before = getVideoPreferences();
  const mediaChanged = before.volume !== prefs.volume || before.mediaMuted !== prefs.mediaMuted;
  const loopChanged = before.isLooping !== prefs.isLooping;
  // The next tap reads the new rate immediately; storage and every mounted
  // player's preference listener must not run in the control's input event.
  cached = prefs; pendingSave = prefs;
  if (mediaChanged) mediaListeners.forEach(fn => fn());
  if (loopChanged) loopListeners.forEach(fn => fn());
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 0);
}
if (typeof window !== 'undefined') window.addEventListener('pagehide', flushSave);

/**
 * Set the playback rate. With the creator whose video is playing, the rate is
 * remembered for them alone and every other video keeps its own speed. With
 * no creator it becomes the general rate.
 */
export function setPlaybackRate(rate: number, creatorId?: string | null) {
  const prefs = getVideoPreferences();
  const key = normaliseCreator(creatorId);
  save(key
    ? { ...prefs, ratesByCreator: { ...prefs.ratesByCreator, [key]: rate } }
    : { ...prefs, playbackRate: rate });
}

/** The rate to start a creator's video at — theirs if pinned, else the general one. */
export function getPlaybackRateFor(creatorId?: string | null): number {
  const prefs = getVideoPreferences();
  const key = normaliseCreator(creatorId);
  const pinned = key ? prefs.ratesByCreator[key] : undefined;
  return typeof pinned === 'number' && pinned > 0 ? pinned : prefs.playbackRate;
}

/** How many channels have a pinned rate — drives the settings row's count. */
export function getCreatorPlaybackRateCount(): number {
  return Object.keys(getVideoPreferences().ratesByCreator).length;
}

/** Forget every per-channel rate. The global rate is left alone. */
export function clearCreatorPlaybackRates() {
  const prefs = getVideoPreferences();
  save({ ...prefs, ratesByCreator: {} });
}

/** The whole map, for the account sync to push. */
export function getCreatorPlaybackRates(): Record<string, number> {
  return { ...getVideoPreferences().ratesByCreator };
}

/**
 * Replace the map wholesale — what the account sync applies on sign-in, so a
 * device adopts the channels tuned on another one. Server wins: a rate this
 * device set while signed out is not merged back in, or a channel deliberately
 * reset elsewhere would keep coming back.
 */
export function setCreatorPlaybackRates(rates: Record<string, number>) {
  const clean: Record<string, number> = {};
  for (const [creator, rate] of Object.entries(rates ?? {})) {
    const key = normaliseCreator(creator);
    if (key && typeof rate === 'number' && rate > 0) clean[key] = rate;
  }
  const prefs = getVideoPreferences();
  save({ ...prefs, ratesByCreator: clean });
}

function normaliseCreator(creatorId?: string | null): string | null {
  const key = (creatorId ?? '').trim().toLowerCase();
  return key || null;
}

export function setIsLooping(looping: boolean) {
  const prefs = getVideoPreferences();
  const next = { ...prefs, isLooping: looping };
  // Persist in the tap before a close or suspension can stop the save timer.
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  save(next);
}

const subscribeLoop = (fn: () => void) => { loopListeners.add(fn); return () => loopListeners.delete(fn); };
export const useMediaLooping = () => useSyncExternalStore(subscribeLoop, () => getVideoPreferences().isLooping, () => false);

export function setVolume(volume: number) {
  const prefs = getVideoPreferences();
  save({ ...prefs, volume: Math.max(0, Math.min(1, volume)) });
}

export function formatRate(rate: number): string {
  return String(Number(rate.toFixed(2)));
}

/**
 * Speeds the players step through. 3x and 4x are for skimming; the browser
 * plays the same file faster, so nothing extra is streamed.
 *
 * Apple browsers play our HLS ladders natively (lib/hls-vod), and their engine
 * only plays a stream past 2x when it carries an I-frame playlist, which ours
 * do not: there it stutters or stops. Those browsers stop at 2x.
 */
export const PLAYBACK_RATES = [0.5, 1, 1.25, 1.5, 2, 3, 4] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];
const APPLE_TOP_RATE = 2;

function isAppleEngine(): boolean {
  return typeof navigator !== 'undefined' && /apple/i.test(navigator.vendor || '');
}

/** The speeds this browser can really play. */
export function playbackRates(): readonly PlaybackRate[] {
  return isAppleEngine() ? PLAYBACK_RATES.filter((r) => r <= APPLE_TOP_RATE) : PLAYBACK_RATES;
}

/** The speed after `current`, wrapping back to the slowest. */
export function nextPlaybackRate(current: number): PlaybackRate {
  const rates = playbackRates();
  const idx = rates.indexOf(current as PlaybackRate);
  return rates[(idx + 1) % rates.length];
}

export const subscribeMedia = (fn: () => void) => { mediaListeners.add(fn); return () => mediaListeners.delete(fn); };
export function getMediaVolume(): number {
  const v = getVideoPreferences().volume;
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : DEFAULTS.volume;
}
export const useMediaVolume = () => useSyncExternalStore(subscribeMedia, getMediaVolume, () => DEFAULTS.volume);
/**
 * Whether a video the viewer opened (post page, fullscreen, a tap on play)
 * should start silent. Only their own mute tap counts: the feed's automatic
 * muting never wrote here, so with no choice on record it plays with sound.
 */
export const openedVideoMuted = () => getVideoPreferences().mediaMuted === true;
export const useMediaMuted = () => useSyncExternalStore(subscribeMedia, () => getVideoPreferences().mediaMuted === true, () => false);
export function setMediaMuted(muted: boolean) {
  const prefs = { ...getVideoPreferences(), mediaMuted: muted };
  // Closing or suspending the app can stop timers without a pagehide event.
  // Commit this choice in the tap itself; notifications can remain deferred.
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch {}
  save(prefs);
}
