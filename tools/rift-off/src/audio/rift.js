/**
 * AUDIO / RIFT: every sound that is not a real-world noise. Energy bolts, dash,
 * blade, grenade, gate, pads, pickups, waves, medals. Each is a short list of
 * layers: a tone that slides from one pitch to another, or filtered noise that
 * does the same.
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
const SOUNDS = {
  zap_rifle: [['sawtooth', 0, 2300, 190, 0.001, 0.09, 0.5, 4200], ['square', 0, 1150, 95, 0.001, 0.07, 0.24, 2400]],
  zap_smg: [['sawtooth', 0, 3100, 420, 0.001, 0.055, 0.42, 5200], ['square', 0, 1550, 210, 0.001, 0.045, 0.2, 3000]],
  zap_shotgun: [['sawtooth', 0, 900, 48, 0.001, 0.24, 0.8, 2200], ['noise', 0, 3200, 260, 0.001, 0.2, 0.8, 0.8]],
  zap_rail: [['sawtooth', 0, 5200, 60, 0.001, 0.42, 0.6, 6000], ['sine', 0.02, 1900, 1400, 0.002, 0.7, 0.18], ['noise', 0, 6000, 400, 0.001, 0.5, 0.5, 1.4]],
  zap_pistol: [['square', 0, 2000, 260, 0.001, 0.08, 0.36, 3800], ['sine', 0, 420, 80, 0.001, 0.1, 0.5]],
  dash: [['noise', 0, 500, 4200, 0.03, 0.2, 0.9, 1.1], ['sine', 0, 160, 620, 0.02, 0.16, 0.35]],
  jump2: [['noise', 0, 900, 3000, 0.01, 0.13, 0.5, 1], ['triangle', 0, 330, 880, 0.01, 0.13, 0.35]],
  slash: [['noise', 0, 5200, 900, 0.012, 0.16, 1, 2.2], ['sawtooth', 0, 900, 240, 0.004, 0.12, 0.2, 2600]],
  throw: [['noise', 0, 700, 1900, 0.03, 0.12, 0.5, 1.3], ['sine', 0.02, 520, 780, 0.01, 0.14, 0.25]],
  implode: [['sine', 0, 60, 900, 0.45, 0.06, 0.9], ['sawtooth', 0, 90, 1500, 0.48, 0.05, 0.4, 2600], ['noise', 0, 300, 6000, 0.48, 0.05, 0.7, 1.5]],
  pad: [['sine', 0, 140, 1100, 0.01, 0.34, 0.8], ['noise', 0, 400, 5000, 0.02, 0.3, 0.6, 1]],
  gate: [['sine', 0, 1400, 110, 0.01, 0.7, 0.7], ['sawtooth', 0, 220, 880, 0.12, 0.5, 0.24, 1800], ['noise', 0, 6000, 300, 0.02, 0.7, 0.6, 1]],
  arrive: [['sawtooth', 0, 1700, 70, 0.18, 0.3, 0.5, 2400], ['noise', 0, 3000, 200, 0.2, 0.28, 0.5, 1.2]],
  pickup: [['triangle', 0, 660, 660, 0.004, 0.1, 0.5], ['triangle', 0.07, 990, 990, 0.004, 0.1, 0.5], ['triangle', 0.14, 1320, 1320, 0.004, 0.24, 0.5]],
  ready: [['triangle', 0, 440, 880, 0.02, 0.22, 0.5], ['triangle', 0.12, 1320, 1320, 0.004, 0.4, 0.4]],
  overdrive: [['sawtooth', 0, 55, 440, 0.3, 0.7, 0.8, 2800], ['sawtooth', 0, 55.6, 443, 0.3, 0.7, 0.8, 2800], ['noise', 0, 200, 7000, 0.32, 0.6, 0.7, 1]],
  chain: [['square', 0, 784, 784, 0.002, 0.07, 0.26, 4000], ['square', 0.06, 1175, 1175, 0.002, 0.16, 0.26, 4000]],
  level: [['triangle', 0, 523, 523, 0.004, 0.12, 0.45], ['triangle', 0.09, 784, 784, 0.004, 0.12, 0.45], ['triangle', 0.18, 1047, 1047, 0.004, 0.36, 0.45]],
  wave: [['sawtooth', 0, 87, 87, 0.02, 0.8, 0.6, 900], ['sawtooth', 0, 131, 130, 0.02, 0.8, 0.45, 1100], ['noise', 0, 200, 2600, 0.3, 0.6, 0.4, 0.9]],
  boss: [['sawtooth', 0, 58, 44, 0.05, 1.7, 0.9, 700], ['sawtooth', 0, 61.5, 46, 0.05, 1.7, 0.7, 800], ['square', 0.4, 116, 87, 0.02, 1.1, 0.3, 600]],
  win: [['sawtooth', 0, 349, 349, 0.01, 0.2, 0.3, 2600], ['sawtooth', 0.15, 440, 440, 0.01, 0.2, 0.3, 2600], ['sawtooth', 0.3, 523, 523, 0.01, 0.9, 0.35, 3000], ['sawtooth', 0.3, 698, 698, 0.01, 0.9, 0.3, 3000]],
  lose: [['sawtooth', 0, 349, 330, 0.01, 0.3, 0.32, 1700], ['sawtooth', 0.26, 294, 277, 0.01, 0.3, 0.32, 1400], ['sawtooth', 0.52, 208, 104, 0.01, 1.1, 0.4, 1000]],
  down: [['sine', 0, 220, 38, 0.004, 0.8, 1], ['noise', 0, 2400, 120, 0.004, 0.7, 0.6, 0.8]],
  tick: [['square', 0, 1250, 1250, 0.001, 0.05, 0.22, 3400]],
  go: [['square', 0, 1870, 1870, 0.001, 0.3, 0.24, 4600], ['sawtooth', 0, 220, 880, 0.02, 0.3, 0.3, 2400]],
  break: [['noise', 0, 5200, 300, 0.002, 0.34, 0.9, 1], ['square', 0, 620, 40, 0.002, 0.3, 0.3, 1800], ['sine', 0.03, 1500, 180, 0.002, 0.2, 0.3]],
  ui_move: [['square', 0, 900, 900, 0.001, 0.022, 0.12, 2600]],
};
const SEND = { gate: 0.9, implode: 0.8, boss: 0.8, wave: 0.7, overdrive: 0.7, zap_rail: 0.9, zap_shotgun: 0.5, arrive: 0.7, break: 0.4, ui_move: 0, tick: 0.05 };

export const isRift = (name) => name in SOUNDS;

export function riftSound(actx, rng, name, o = {}) {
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
