/**
 * The sound of an incoming call.
 *
 * The incoming-call screen used to appear in silence, so a call to a laptop in
 * another tab or a phone on the desk went unnoticed. While a call is waiting
 * this loops a short ringtone, buzzes phones that can (Android browsers), and
 * flashes the tab title. Answering, declining or the call ending stops all three.
 *
 * Browsers only let a page make sound after the reader has used it once; when
 * that hasn't happened yet the title flash is what's left.
 */

import { readRingtone } from './ringtone-choice';

/** Buzz, rest, buzz, long rest: the rhythm people read as a phone ringing. */
const RING_BUZZ = [700, 300, 700];
const RING_CYCLE_MS = 3000;

let incomingOut: GainNode | null = null;
let buzzTimer: ReturnType<typeof setInterval> | null = null;
let titleTimer: ReturnType<typeof setInterval> | null = null;
let savedTitle: string | null = null;
/** Stops the picked ringtone; null while the plain Riftn ring is the sound. */
let stopPicked: (() => void) | null = null;
let buzzes = true;

/**
 * Play the ringtone picked in Settings > Messages. Anything that goes wrong
 * hands back to the Riftn ring, so a call never comes in silent.
 */
function startPicked(): void {
  const saved = readRingtone();
  buzzes = saved.pick !== 'own' || saved.own?.vibrate !== false;
  if (saved.pick === 'riftn') return;
  const ctx = audioContext();
  if (!ctx) return;
  let stopped = false;
  let stopSound: (() => void) | null = null;
  const stop = () => { stopped = true; stopSound?.(); };
  const plain = () => {
    if (stopped) return;
    stop();
    stopPicked = null;
    ringAndBuzz();
  };
  stopPicked = stop;
  void import('./ring-player').then(async player => {
    const ring = await player.savedRing(ctx, saved);
    if (stopped) return;
    if (!ring) { plain(); return; }
    stopSound = player.loopRing(ctx, ring, plain);
  }).catch(plain);
}

function ringAndBuzz() {
  if (buzzes) {
    try { navigator.vibrate?.(RING_BUZZ); } catch { /* no motor */ }
  }
  if (stopPicked) return;
  // Use the phone double ring with its own output so stopping caller audio
  // cannot silence an incoming call.
  try {
    const ctx = audioContext();
    // Queue the first ring while resume() settles, but never stack missed rings.
    if (ctx && (!incomingOut || ctx.state === 'running')) {
      if (!incomingOut) {
        incomingOut = ctx.createGain();
        incomingOut.connect(ctx.destination);
      }
      scheduleRingCycle(ctx, incomingOut, 'ringing', ctx.currentTime);
    }
  } catch { /* Vibration and the tab title still signal the call. */ }
}

export function startCallRingtone(titleLine: string): void {
  if (typeof window === 'undefined' || buzzTimer) return;
  startPicked();
  ringAndBuzz();
  buzzTimer = setInterval(ringAndBuzz, RING_CYCLE_MS);
  savedTitle = document.title;
  let on = false;
  titleTimer = setInterval(() => {
    on = !on;
    document.title = on ? titleLine : savedTitle ?? document.title;
  }, 1000);
}

export function stopCallRingtone(): void {
  if (!buzzTimer) return;
  clearInterval(buzzTimer);
  if (titleTimer) clearInterval(titleTimer);
  buzzTimer = null;
  titleTimer = null;
  try { navigator.vibrate?.(0); } catch { /* nothing to stop */ }
  stopPicked?.();
  stopPicked = null;
  try { incomingOut?.disconnect(); } catch { /* already stopped */ }
  incomingOut = null;
  if (savedTitle !== null) {
    document.title = savedTitle;
    savedTitle = null;
  }
}

/**
 * What the caller hears while waiting, drawn with Web Audio rather than a
 * file. "calling": a soft single beep while the other device hasn't got the
 * call yet. "ringing": the double ring once it has.
 */
export type RingbackKind = 'calling' | 'ringing';
const RINGBACK: Record<RingbackKind, { freqs: number[]; bursts: Array<[number, number]>; cycle: number; level: number }> = {
  calling: { freqs: [425], bursts: [[0, 0.3]], cycle: 2.2, level: 0.05 },
  ringing: { freqs: [400, 450], bursts: [[0, 0.4], [0.6, 0.4]], cycle: 3, level: 0.07 },
};
let ringbackCtx: AudioContext | null = null;
let ringbackOut: GainNode | null = null;
let ringbackKind: RingbackKind | null = null;
let ringbackTimer: ReturnType<typeof setTimeout> | null = null;

/** The one audio context calls and ringtone previews share. */
export function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ringbackCtx ??= new Ctor();
    void ringbackCtx.resume().catch(() => undefined);
    return ringbackCtx;
  } catch {
    return null;
  }
}

/** Call from the tap that starts a call: browsers only let sound start from a tap. */
export function primeCallAudio(): void {
  audioContext();
}

function scheduleRingCycle(ctx: AudioContext, out: GainNode, kind: RingbackKind, at: number) {
  const { freqs, bursts, level } = RINGBACK[kind];
  for (const [start, length] of bursts) {
    const from = at + start;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, from);
    env.gain.linearRampToValueAtTime(level, from + 0.02);
    env.gain.setValueAtTime(level, from + length - 0.03);
    env.gain.linearRampToValueAtTime(0, from + length);
    env.connect(out);
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq;
      osc.connect(env);
      osc.start(from);
      osc.stop(from + length + 0.02);
    }
  }
}

export function startCallRingback(kind: RingbackKind = 'ringing'): void {
  if (ringbackKind === kind && ringbackOut) return;
  stopCallRingback();
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const out = ctx.createGain();
    out.connect(ctx.destination);
    ringbackOut = out;
    ringbackKind = kind;
    let next = ctx.currentTime + 0.05;
    const tick = () => {
      if (ringbackOut !== out) return;
      // Book a couple of seconds ahead so a busy or background tab keeps time.
      while (next < ctx.currentTime + 2) {
        scheduleRingCycle(ctx, out, kind, next);
        next += RINGBACK[kind].cycle;
      }
      ringbackTimer = setTimeout(tick, 500);
    };
    tick();
  } catch {
    // A silent ringback never blocks the call.
  }
}

export function stopCallRingback(): void {
  if (ringbackTimer) clearTimeout(ringbackTimer);
  ringbackTimer = null;
  const out = ringbackOut;
  ringbackOut = null;
  ringbackKind = null;
  if (out) {
    try { out.disconnect(); } catch { /* already gone */ }
  }
}
