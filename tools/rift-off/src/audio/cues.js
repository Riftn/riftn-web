/**
 * AUDIO / CUES: everything that is not a gun, a footstep or an impact. The
 * machines (their steps, the growl when they find you), your knife, the string
 * of the crossbow, the ticking bomb, and the few short signals the modes use,
 * played on wood, skin and wire rather than on a synthesiser. Each is a short
 * list of layers: a tone that slides from one pitch to another, or filtered
 * noise that does the same.
 */
import { ad, biquad, gain, sweep } from './dsp.js';

let noise = null;
function noiseBuffer(actx) {
  if (noise?.sampleRate === actx.sampleRate) return noise;
  noise = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
  const d = noise.getChannelData(0);
  let x = 1;
  for (let i = 0; i < d.length; i++) {
    x = (x * 16807) % 2147483647;
    d[i] = (x / 2147483647) * 2 - 1;
  }
  return noise;
}

// Tone:  ['saw'|'square'|'sine'|'triangle', start, from Hz, to Hz, attack, decay, level, lowpass Hz]
// Noise: ['noise', start, from Hz, to Hz, attack, decay, level, Q]
const pluck = (at, hz, level = 0.5, len = 0.5) => [
  ['triangle', at, hz, hz, 0.003, len, level, hz * 5],
  ['sine', at, hz * 2.01, hz * 2, 0.002, len * 0.4, level * 0.3],
  ['noise', at, hz * 6, hz * 3, 0.001, 0.02, level * 0.35, 1.5],
];
const drum = (at, level = 0.9, hz = 92) => [
  ['sine', at, hz * 1.7, hz * 0.62, 0.002, 0.34, level],
  ['noise', at, 700, 160, 0.001, 0.1, level * 0.5, 0.8],
];
const SOUNDS = {
  string: [['triangle', 0, 210, 96, 0.001, 0.12, 0.9, 1400], ['noise', 0, 2600, 500, 0.001, 0.05, 0.7, 1.2], ['noise', 0.012, 900, 3800, 0.01, 0.16, 0.28, 2.2], ['sine', 0, 74, 52, 0.002, 0.09, 0.6]],
  dash: [['noise', 0, 260, 1300, 0.03, 0.15, 0.9, 0.9], ['noise', 0.1, 420, 180, 0.01, 0.14, 0.7, 0.8]],
  slash: [['noise', 0, 900, 3400, 0.03, 0.09, 0.8, 1.7]],
  clang: [['noise', 0, 2600, 700, 0.001, 0.07, 1, 1.1], ['sine', 0, 1370, 1355, 0.001, 0.2, 0.3], ['sine', 0, 2210, 2190, 0.001, 0.13, 0.2], ['sine', 0, 150, 70, 0.001, 0.12, 0.9]],
  throw: [['noise', 0, 500, 1300, 0.04, 0.1, 0.6, 1.2]],
  tock: [['square', 0, 2300, 2300, 0.0005, 0.014, 0.34, 5200], ['sine', 0, 940, 900, 0.0005, 0.03, 0.4]],
  arrive: [['noise', 0, 240, 900, 0.25, 0.4, 0.8, 0.8], ['sawtooth', 0.1, 46, 96, 0.3, 0.35, 0.4, 420], ['noise', 0.45, 2100, 800, 0.002, 0.06, 0.6, 2.5]],
  king: [['sawtooth', 0, 38, 61, 0.7, 1.7, 0.9, 380], ['sawtooth', 0.05, 57, 92, 0.7, 1.6, 0.6, 520], ['noise', 0, 180, 700, 0.8, 1.4, 0.7, 0.7]],
  growl: [['sawtooth', 0, 92, 66, 0.05, 0.42, 0.7, 560], ['sawtooth', 0, 95, 69, 0.05, 0.42, 0.5, 760], ['noise', 0, 1500, 500, 0.02, 0.16, 0.3, 2.4]],
  step_light: [['noise', 0, 420, 150, 0.002, 0.07, 0.7, 0.8], ['noise', 0, 2500, 1500, 0.001, 0.025, 0.14, 3], ['sawtooth', 0.02, 300, 210, 0.02, 0.09, 0.035, 1400]],
  step_heavy: [['sine', 0, 78, 34, 0.003, 0.24, 1, 0], ['noise', 0, 320, 90, 0.002, 0.16, 0.9, 0.7], ['noise', 0.01, 1700, 900, 0.001, 0.05, 0.2, 2.6], ['sawtooth', 0.05, 150, 95, 0.04, 0.2, 0.06, 700]],
  pickup: [['noise', 0, 1100, 600, 0.004, 0.05, 0.6, 1.2], ['sine', 0.05, 320, 300, 0.002, 0.07, 0.5], ['noise', 0.09, 2600, 1800, 0.002, 0.05, 0.35, 2.2]],
  wake: [['noise', 0, 300, 1100, 0.35, 0.45, 0.5, 0.8], ...pluck(0.1, 147, 0.4, 0.9)],
  ready: [...pluck(0, 294, 0.4), ...pluck(0.13, 440, 0.45, 0.8)],
  adrenaline: [...drum(0, 1, 70), ...drum(0.19, 0.9, 66), ...drum(0.62, 1, 70), ...drum(0.81, 0.9, 66), ['noise', 0, 200, 1500, 0.35, 0.7, 0.35, 0.8]],
  chain: [...pluck(0, 587, 0.26, 0.25)],
  level: [...pluck(0, 220, 0.42), ...pluck(0.12, 294, 0.42), ...pluck(0.24, 440, 0.45, 0.9)],
  wave: [...drum(0, 1), ...drum(0.28, 0.7), ...drum(0.42, 1, 80), ['sawtooth', 0, 73, 74, 0.5, 1.1, 0.22, 420]],
  boss: [...drum(0, 1, 62), ...drum(0.55, 1, 58), ...drum(1.1, 1, 54), ['sawtooth', 0, 37, 35, 0.5, 2, 0.7, 330], ['sawtooth', 0, 55.4, 52, 0.6, 2, 0.4, 420]],
  found: [...drum(0, 1, 84), ['sawtooth', 0, 104, 110, 0.02, 0.8, 0.4, 900], ['sawtooth', 0, 147, 156, 0.02, 0.8, 0.34, 1100]],
  win: [...pluck(0, 147, 0.5, 1.4), ...pluck(0.16, 220, 0.5, 1.3), ...pluck(0.32, 294, 0.5, 1.2), ...pluck(0.48, 370, 0.5, 1.8), ...pluck(0.64, 440, 0.45, 2)],
  lose: [...pluck(0, 220, 0.5, 1.2), ...pluck(0.3, 175, 0.5, 1.2), ...pluck(0.6, 147, 0.55, 1.8), ['sawtooth', 0.6, 73, 70, 0.4, 1.5, 0.2, 380]],
  down: [['sine', 0, 130, 34, 0.004, 0.8, 1], ['noise', 0, 700, 90, 0.004, 0.6, 0.7, 0.7]],
  tick: [['sine', 0, 760, 720, 0.0008, 0.045, 0.6], ['noise', 0, 1800, 1200, 0.0005, 0.014, 0.35, 2]],
  go: [...drum(0, 1, 96), ...pluck(0, 294, 0.4, 0.7)],
  break: [['noise', 0, 3600, 300, 0.002, 0.3, 1, 0.9], ['sine', 0, 980, 900, 0.001, 0.24, 0.22], ['sine', 0, 1730, 1600, 0.001, 0.18, 0.16], ['sawtooth', 0.05, 240, 38, 0.02, 0.9, 0.3, 900], ['noise', 0.3, 1900, 500, 0.004, 0.3, 0.4, 1.6]],
  ui_move: [['noise', 0, 1700, 1300, 0.001, 0.018, 0.3, 2.2]],
};
const SEND = { king: 0.9, growl: 0.6, boss: 0.8, wave: 0.6, found: 0.6, arrive: 0.5, break: 0.5, step_heavy: 0.4, step_light: 0.2, string: 0.25, tock: 0.25, ui_move: 0, tick: 0.1 };

export const isCue = (name) => name in SOUNDS;

export function cueSound(actx, rng, name, o = {}) {
  const t0 = o.when ?? actx.currentTime;
  const out = gain(actx, o.level ?? 1);
  const bend = 1 + rng.signed() * 0.05;
  let end = t0;
  for (const [type, at, from, to, a, d, level, shape] of SOUNDS[name]) {
    const t = t0 + at;
    const stop = t + a + d + 0.03;
    const g = gain(actx, 0);
    ad(g.gain, t, level, a, d);
    let src;
    if (type === 'noise') {
      src = actx.createBufferSource();
      src.buffer = noiseBuffer(actx);
      src.loop = true;
      const f = biquad(actx, 'bandpass', from, shape);
      sweep(f.frequency, t, from * bend, to * bend, a + d);
      src.connect(f);
      f.connect(g);
      src.start(t, rng.float() * 0.8);
    } else {
      src = actx.createOscillator();
      src.type = type;
      sweep(src.frequency, t, from * bend, to * bend, a + d);
      if (shape) {
        const f = biquad(actx, 'lowpass', shape, 0.9);
        src.connect(f);
        f.connect(g);
      } else src.connect(g);
      src.start(t);
    }
    g.connect(out);
    src.stop(stop);
    end = Math.max(end, stop);
  }
  return { node: out, end, send: SEND[name] ?? 0.25 };
}
