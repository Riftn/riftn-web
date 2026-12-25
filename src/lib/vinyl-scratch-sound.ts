/**
 * The sound of a record being scratched
 * =====================================
 * One short loop, drawn in code: the hiss of the needle over a vocal-like
 * buzz. It is silent until the record moves; the speed of the hand sets both
 * its pitch and its level, so a slow drag growls and a flick squeaks.
 * The app draws the same loop (riftn-mobile libs/vinyl-scratch-sound.ts).
 *
 * @module lib/vinyl-scratch-sound
 */

export const SCRATCH_RATE = 22050;
/** Half a second: every tone in it is a multiple of 2 Hz, so the loop has no seam. */
const LENGTH = SCRATCH_RATE / 2;
/** Radians per second at which the scratch is at full level (about two turns). */
const FULL_SPEED = 12;
/** The hand has stopped once no move arrived for this long. */
const REST_MS = 90;
const LEVEL = 0.5;

/** The loop as mono samples, -1 to 1. */
export function drawScratch(): Float32Array<ArrayBuffer> {
  const out = new Float32Array(LENGTH);
  let seed = 7;
  const noise = Float32Array.from({ length: LENGTH }, () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return (seed / 0x7fffffff) * 2 - 1;
  });
  // Two passes over the same noise, so the filters end where they began.
  let low = 0;
  let band = 0;
  for (let i = 0; i < LENGTH * 2; i++) {
    const n = i % LENGTH;
    low += 0.45 * (noise[n] - low);
    band += 0.12 * (low - band);
    if (i >= LENGTH) out[n] = (low - band) * 0.9;
  }
  for (let harmonic = 1; harmonic <= 16; harmonic++) {
    const hz = harmonic * 160;
    // Louder around 900 Hz and 2 kHz, like an open vowel under the needle.
    const level = 0.3 * Math.exp(-(((hz - 900) / 420) ** 2)) + 0.18 * Math.exp(-(((hz - 2000) / 380) ** 2)) + 0.05;
    for (let n = 0; n < LENGTH; n++) out[n] += level * Math.sin((2 * Math.PI * hz * n) / SCRATCH_RATE + harmonic * harmonic);
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let n = 0; n < LENGTH; n++) out[n] = (out[n] / peak) * 0.8;
  return out;
}

/** Level (0-1) and playback rate for a hand turning at this many radians a second. */
export function scratchTone(speed: number): { level: number; rate: number } {
  const pull = Math.min(1, Math.abs(speed) / FULL_SPEED);
  return { level: Math.sqrt(pull), rate: 0.6 + 1.2 * pull };
}

let context: AudioContext | null = null;
let loop: AudioBuffer | null = null;
let playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let movedAt = 0;
let rest: number | undefined;

/** The record turned by `radians`. `volume` is the song's own volume (0 when muted). */
export function scratchBy(radians: number, volume: number): void {
  try {
    if (volume <= 0) { stopScratch(); return; }
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    if (!loop) {
      loop = context.createBuffer(1, LENGTH, SCRATCH_RATE);
      loop.copyToChannel(drawScratch(), 0);
    }
    const now = performance.now();
    if (!playing) {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = loop;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(context.destination);
      source.start();
      playing = { source, gain };
      movedAt = now - 16;
    }
    const { level, rate } = scratchTone(radians / (Math.max(8, Math.min(REST_MS, now - movedAt)) / 1000));
    movedAt = now;
    playing.source.playbackRate.setTargetAtTime(rate, context.currentTime, 0.015);
    playing.gain.gain.setTargetAtTime(level * LEVEL * volume, context.currentTime, 0.012);
    window.clearTimeout(rest);
    // A hand holding the record still makes no sound.
    rest = window.setTimeout(() => { if (context) playing?.gain.gain.setTargetAtTime(0, context.currentTime, 0.02); }, REST_MS);
  } catch {
    // The song still follows the hand without the sound.
  }
}

/** The hand is off the record. */
export function stopScratch(): void {
  window.clearTimeout(rest);
  const ending = playing;
  playing = null;
  if (!ending || !context) return;
  ending.gain.gain.setTargetAtTime(0, context.currentTime, 0.02);
  ending.source.stop(context.currentTime + 0.15);
}
