/**
 * The live timeline's hands on the player
 * =======================================
 * Every way of moving through a live (drag, press, arrow keys, a double tap,
 * the LIVE tag) comes through here, so they all behave the same:
 *
 *  - The place the viewer picked is shown at once and stays shown while its
 *    picture loads. It used to fall back to where the player still was, which
 *    read as "it did not work" and got pressed again.
 *  - Pressing again changes the destination, it does not start a second trip:
 *    the newest pick wins and the ones in between are never downloaded.
 *  - Back to live answers from HLS straight away. A viewer who came off
 *    WebRTC is put back on it behind the scenes, once it has a picture.
 */

import type Hls from 'hls.js';
import { behindForRatio, liveEdgeSnap, timeForBehind, timelineSnap, type TimeshiftSnap } from './timeshift';
import { liveEdgeOf, seekLive, seekStartOf } from './rewind';

/** What the live player hands its controls. Stable for the card's life. */
export interface LiveTimeshift {
  snapshot: () => TimeshiftSnap | null;
  /** Told when the viewer's place changes in a way worth drawing now. */
  subscribe: (listener: () => void) => () => void;
  /** A hand is on the timeline: get ready for the jump. */
  prepare: () => void;
  /** The pointer rests here, 0..1: a press is likely. */
  lookAt: (ratio: number) => void;
  /** 0 (oldest kept) to 1 (live). */
  seek: (ratio: number) => void;
  /** Seconds back (or forward) from where the viewer is, or is headed. False with nowhere to go. */
  jump: (seconds: number) => boolean;
  goLive: () => void;
  togglePlay: () => void;
}

interface Aim {
  behind: number;
  /** When it was picked: a moment slides further back as live moves on. */
  at: number;
  live: boolean;
  /** Where the player was sent; null until it has been. */
  time: number | null;
}

/** Watching behind the live edge on purpose: paused, or moved back. */
export interface TimeshiftState {
  active: boolean;
  /** This viewer was on WebRTC before looking back. */
  fromWhep: boolean;
  /** Where to stand once HLS is open, as seconds behind live at a moment in time. */
  resume: { behind: number; at: number } | null;
  /** Picked, picture still on its way. */
  aim: Aim | null;
}

export const freshTimeshift = (): TimeshiftState => ({ active: false, fromWhep: false, resume: null, aim: null });

export interface TimeshiftPlayer {
  state: { current: TimeshiftState };
  /** The element, while there is a live to move through. */
  video: () => HTMLVideoElement | null;
  hls: () => Hls | null;
  transport: () => 'whep' | 'hls';
  /** The viewer wants it playing. */
  wanted: () => boolean;
  /** How much of this broadcast can be watched back, before the player knows. */
  windowSec: () => number;
  /** Leave WebRTC: it keeps nothing to go back to. */
  toHls: (video: HTMLVideoElement) => void;
  play: (video: HTMLVideoElement) => void;
  togglePlay: () => void;
  prepare: () => void;
  lookAt: (behind: number) => void;
  /** Open WebRTC off screen and swap to it when it has a picture. */
  rejoinWhep?: (signal: AbortSignal) => Promise<void>;
}

/** Presses closer together than this are one trip to the last of them. */
const PRESS_GAP_MS = 250;
/** A place that never loads stops being shown as loading. */
const AIM_LASTS_MS = 15_000;
/** A piece of live video is a keyframe apart: seconds, eight at the worst. */
const LANDED_WITHIN_SEC = 10;

const elapsed = (since: number) => (Date.now() - since) / 1000;

export function createTimeshiftControl(player: TimeshiftPlayer) {
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  let timer: ReturnType<typeof setTimeout> | undefined;
  let movedAt = 0;
  let rejoin: AbortController | null = null;

  const stopRejoin = () => {
    rejoin?.abort();
    rejoin = null;
  };

  /** Edge and window of what is loaded now; null on WebRTC or before HLS is in. */
  const loaded = (video: HTMLVideoElement, hls = player.hls()) => {
    if (video.srcObject) return null;
    const edge = liveEdgeOf(video, hls);
    return edge == null ? null : { edge, start: seekStartOf(video, hls) };
  };

  const snapshot = (): TimeshiftSnap | null => {
    const video = player.video();
    if (!video) return null;
    const state = player.state.current;
    const paused = video.paused || !player.wanted();
    const span = loaded(video);
    const windowSec = span ? timelineSnap(video.currentTime, span.edge, span.start, paused).windowSec : player.windowSec();
    const { aim, resume } = state;
    if (aim && elapsed(aim.at) * 1000 > AIM_LASTS_MS) state.aim = null;
    else if (aim) return { ...liveEdgeSnap(paused, aim.live ? 0 : aim.behind + elapsed(aim.at), windowSec), loading: true };
    if (resume) return liveEdgeSnap(paused, resume.behind + (paused ? elapsed(resume.at) : 0), windowSec);
    // A live opens at zero and steps to the edge once its first piece is in.
    // Until then it stands nowhere: calling that "behind" flashed −5:58.
    if (!span || (!video.currentTime && video.readyState < 2)) return liveEdgeSnap(paused, 0, windowSec);
    const snap = timelineSnap(video.currentTime, span.edge, span.start, paused);
    // Caught back up by itself (a short freeze that cleared): live again.
    if (!paused && snap.behind < 1) state.active = false;
    return snap;
  };

  /** Send the player to the place last picked. */
  const travel = () => {
    const video = player.video();
    const state = player.state.current;
    const { aim } = state;
    if (!video || !aim || aim.live) return;
    movedAt = Date.now();
    const onWhep = player.transport() === 'whep';
    const span = loaded(video);
    if (onWhep || !span) {
      // Nothing behind the edge here yet: swap to HLS and open it there.
      state.fromWhep ||= onWhep;
      state.resume = { behind: aim.behind, at: aim.at };
      if (onWhep) player.toHls(video);
    } else {
      aim.time = seekLive(player.hls(), video, timeForBehind(span.edge, span.start, aim.behind + elapsed(aim.at)));
    }
    if (player.wanted() || !video.paused) player.play(video);
  };

  const moveTo = (behind: number) => {
    const state = player.state.current;
    const underway = !!state.aim;
    stopRejoin();
    state.active = true;
    state.aim = { behind, at: Date.now(), live: false, time: null };
    clearTimeout(timer);
    const wait = underway ? PRESS_GAP_MS - (Date.now() - movedAt) : 0;
    if (wait > 0) timer = setTimeout(travel, wait);
    else travel();
    settle();
    notify();
  };

  const goLive = () => {
    const video = player.video();
    if (!video) return;
    const state = player.state.current;
    clearTimeout(timer);
    stopRejoin();
    state.active = false;
    state.resume = null;
    state.aim = null;
    if (player.transport() === 'hls') {
      const edge = video.srcObject ? null : liveEdgeOf(video, player.hls());
      if (edge == null || Math.abs(edge - video.currentTime) > 1) {
        state.aim = { behind: 0, at: Date.now(), live: true, time: edge == null ? null : seekLive(player.hls(), video, edge) };
      }
      if (state.fromWhep && player.rejoinWhep) {
        rejoin = new AbortController();
        void player.rejoinWhep(rejoin.signal).catch(() => undefined);
      }
    }
    player.play(video);
    settle();
    notify();
  };

  /** The element reports in: is the picture the viewer asked for on screen? */
  const settle = () => {
    const video = player.video();
    const { aim } = player.state.current;
    if (!video || !aim || video.seeking || video.readyState < 2 || !video.videoWidth) return;
    if (player.transport() === 'whep' ? !aim.live : !!video.srcObject) return;
    if (!aim.live && aim.time == null) return;
    if (aim.time != null && !video.srcObject && Math.abs(video.currentTime - aim.time) > LANDED_WITHIN_SEC) return;
    player.state.current.aim = null;
    notify();
  };

  return {
    snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    prepare: player.prepare,
    lookAt: (ratio: number) => {
      const snap = snapshot();
      if (snap) player.lookAt(behindForRatio(ratio, snap.windowSec));
    },
    seek: (ratio: number) => {
      const snap = snapshot();
      if (snap) moveTo(behindForRatio(ratio, snap.windowSec));
    },
    jump: (seconds: number) => {
      const snap = snapshot();
      if (!snap?.windowSec || (seconds > 0 && snap.behind <= 0)) return false;
      const behind = Math.min(snap.windowSec, snap.behind - seconds);
      if (behind <= 0) goLive();
      else moveTo(behind);
      return true;
    },
    goLive,
    togglePlay: player.togglePlay,
    notify,
    settle,
    /**
     * The place HLS should open on, asked by the player once its playlist is
     * in. Null when the viewer is at live.
     */
    takeMoment: (hls: Hls): number | null => {
      const video = player.video();
      const state = player.state.current;
      const span = video && loaded(video, hls);
      if (!span || !state.resume) return null;
      const time = timeForBehind(span.edge, span.start, state.resume.behind + elapsed(state.resume.at));
      state.resume = null;
      if (state.aim && !state.aim.live) state.aim.time = time;
      return time;
    },
    /** Keep the controls in step with this element until the returned call. */
    follow: (video: HTMLVideoElement): (() => void) => {
      const events = ['seeked', 'loadeddata', 'canplay', 'playing', 'timeupdate'] as const;
      const changed = ['play', 'pause'] as const;
      events.forEach((event) => video.addEventListener(event, settle));
      changed.forEach((event) => video.addEventListener(event, notify));
      return () => {
        events.forEach((event) => video.removeEventListener(event, settle));
        changed.forEach((event) => video.removeEventListener(event, notify));
      };
    },
    dispose: () => {
      clearTimeout(timer);
      stopRejoin();
    },
  } satisfies LiveTimeshift & Record<string, unknown>;
}

export type TimeshiftControl = ReturnType<typeof createTimeshiftControl>;
