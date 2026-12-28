/**
 * AUDIO / MUSIC: written note by note as it plays. A bowed drone, a plucked
 * string and a lot of room. While nothing has noticed you that is all there is.
 * The more of them know where you are the more drums come in, until it is
 * mostly drums. `heat` (0..1) says how bad it is.
 */
import { biquad, gain } from './dsp.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// D minor going nowhere in a hurry. Two bars each: root, drone notes.
const CHORDS = [
  [38, [50, 57, 62]], [38, [50, 57, 64]], [34, [46, 53, 62]], [41, [48, 57, 60]],
  [43, [50, 55, 62]], [38, [50, 57, 65]], [34, [46, 58, 62]], [45, [52, 57, 61]],
];
/** Plucked phrases: [step, note, length in steps]. Picked by the bar. */
const PHRASES = [
  [[0, 62, 8], [6, 65, 6], [8, 69, 10]],
  [[2, 67, 6], [8, 65, 4], [12, 62, 10]],
  [],
  [[0, 57, 10], [8, 62, 6], [14, 64, 8]],
  [[4, 69, 6], [8, 72, 6], [12, 69, 10]],
  [],
  [[0, 65, 6], [4, 64, 4], [8, 62, 14]],
  [[10, 57, 10]],
];
const LOW = [0, 3, 6, 8, 11, 14];

export class Music {
  constructor(actx, out) {
    this.actx = actx;
    this.out = gain(actx, 0.0001);
    this.out.connect(out);
    this.drums = gain(actx, 1);
    this.drums.connect(this.out);
    this.echo = actx.createDelay(1.5);
    this.echo.delayTime.value = 0.55;
    const fb = gain(actx, 0.42);
    const tone = biquad(actx, 'lowpass', 1700, 0.5);
    this.echo.connect(tone);
    tone.connect(fb);
    fb.connect(this.echo);
    tone.connect(this.out);
    this.kind = null;
    this.heat = 0;
    this.step = 0;
    this.next = 0;
    const n = (this.noise = actx.createBuffer(1, actx.sampleRate / 2, actx.sampleRate));
    const d = n.getChannelData(0);
    let x = 7;
    for (let i = 0; i < d.length; i++) d[i] = ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1;
    this._strings = new Map();
  }

  play(kind) {
    if (this.kind === kind) return;
    this.kind = kind;
    this.step = 0;
    this.next = this.actx.currentTime + 0.12;
    this.beat = 60 / (kind === 'fight' ? 96 : 72) / 4;
    this.echo.delayTime.value = this.beat * 3;
    this.out.gain.setTargetAtTime(1, this.actx.currentTime, 0.8);
  }

  /** One plucked string: a burst of noise going round a loop that dulls it. */
  _string(note) {
    let b = this._strings.get(note);
    if (b) return b;
    const rate = this.actx.sampleRate;
    const len = Math.round(rate * 2.4);
    b = this.actx.createBuffer(1, len, rate);
    const d = b.getChannelData(0);
    const period = Math.max(2, Math.round(rate / hz(note)));
    let x = 77 + note;
    let last = 0;
    for (let i = 0; i < period; i++) {
      x = (x * 16807) % 2147483647;
      last = last * 0.55 + ((x / 2147483647) * 2 - 1) * 0.45;
      d[i] = last;
    }
    const keep = 0.9965 ** (hz(note) / 220);
    for (let i = period; i < len; i++) d[i] = (d[i - period] + d[Math.max(0, i - period - 1)]) * 0.5 * keep;
    for (let i = len - 2000; i < len; i++) d[i] *= (len - i) / 2000;
    this._strings.set(note, b);
    return b;
  }

  _pluck(note, t, level, echo = true) {
    const a = this.actx;
    const s = a.createBufferSource();
    s.buffer = this._string(note);
    const g = gain(a, level);
    s.connect(g);
    g.connect(this.out);
    if (echo) g.connect(this.echo);
    s.start(t);
  }

  /** A bowed note: two rough strings, slightly apart, swelling and fading. */
  _bow(note, t, len, level, cut) {
    const a = this.actx;
    const f = biquad(a, 'lowpass', cut, 0.7);
    const g = gain(a, 0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + len * 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + len);
    f.connect(g);
    g.connect(this.out);
    for (const det of [-6, 7]) {
      const o = a.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(note);
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + len + 0.05);
    }
  }

  _hiss(t, len, level, freq, q = 0.8) {
    const a = this.actx;
    const s = a.createBufferSource();
    s.buffer = this.noise;
    const f = biquad(a, 'bandpass', freq, q);
    const g = gain(a, 0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + len * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(f);
    f.connect(g);
    g.connect(this.drums);
    s.start(t, (this.step % 7) * 0.02, len + 0.02);
  }

  /** A big frame drum. */
  _drum(t, level, pitch = 88) {
    const a = this.actx;
    const o = a.createOscillator();
    o.frequency.setValueAtTime(pitch * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(pitch * 0.6, t + 0.12);
    const g = gain(a, 0);
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    o.connect(g);
    g.connect(this.drums);
    o.start(t);
    o.stop(t + 0.45);
    this._hiss(t, 0.07, level * 0.35, 480);
  }

  _step(t) {
    const s = this.step;
    const bar = Math.floor(s / 16);
    const q = s % 16;
    const [root, notes] = CHORDS[Math.floor(bar / 2) % CHORDS.length];
    const fight = this.kind === 'fight';
    const heat = fight ? this.heat : 0;
    if (s % 32 === 0) {
      const len = this.beat * 38;
      this._bow(root, t, len, 0.06 + heat * 0.05, 320 + heat * 500);
      for (const n of notes) this._bow(n, t, len, 0.012 + heat * 0.01, 800 + heat * 900);
    }
    if (heat < 0.55) for (const [at, n] of PHRASES[(bar * 5 + (fight ? 2 : 0)) % PHRASES.length]) if (q === at) this._pluck(n, t, (fight ? 0.2 : 0.34) * (1 - heat));
    if (!fight) {
      if (q === 0 && bar % 2 === 0) this._pluck(root + 12, t, 0.3);
      return;
    }
    if (heat > 0.12) {
      if (q === 0) this._drum(t, 0.34 + heat * 0.4, 74);
      if (q === 10 && heat > 0.25) this._drum(t, 0.2 + heat * 0.3, 82);
      if (LOW.includes(q)) this._pluck(root + (q === 11 ? 12 : 0), t, 0.16 + heat * 0.3, false);
    }
    if (heat > 0.35) {
      if (q % 4 === 2) this._hiss(t, 0.09, 0.06 + heat * 0.08, 5200, 1.6);
      if (q === 4 || q === 12) this._drum(t, 0.2 + heat * 0.25, 128);
    }
    if (heat > 0.65) {
      if (q % 2 === 0) this._hiss(t, 0.05, 0.09, 6800, 1.2);
      if ([3, 6, 7, 14, 15].includes(q)) this._drum(t, 0.26, 108 + (q % 3) * 22);
    }
  }

  /** Writes a little ahead of the clock. A long hitch skips notes, it never piles them up. */
  update(heat) {
    if (!this.kind) return;
    this.heat += (heat - this.heat) * (heat > this.heat ? 0.03 : 0.006);
    const now = this.actx.currentTime;
    if (this.next < now) {
      const miss = Math.ceil((now - this.next) / this.beat);
      this.step += miss;
      this.next += miss * this.beat;
    }
    while (this.next < now + 0.22) {
      this._step(this.next);
      this.next += this.beat;
      this.step++;
    }
  }

  stop() {
    this.kind = null;
    this.out.gain.setTargetAtTime(0.0001, this.actx.currentTime, 0.3);
  }
}
