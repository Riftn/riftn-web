/**
 * AUDIO / MUSIC: a synthwave loop written note by note as it plays. The menu
 * gets pads, bass and a slow lead. A fight adds drums and a busy arpeggio, and
 * the more is going on the more of it you hear.
 */
import { biquad, gain } from './dsp.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
// F minor, D flat, A flat, E flat, then a darker turn. Two bars each.
const CHORDS = [
  [41, [65, 68, 72, 75]], [37, [65, 68, 73, 77]], [44, [63, 68, 72, 75]], [39, [63, 67, 70, 74]],
  [41, [65, 68, 72, 77]], [37, [61, 68, 72, 77]], [34, [61, 65, 70, 73]], [36, [64, 67, 70, 72]],
];
const ARP = [0, 1, 2, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2];
const LEAD = [[0, 72, 6], [6, 75, 2], [8, 77, 6], [14, 75, 2], [16, 72, 8], [24, 70, 4], [28, 68, 4]];

export class Music {
  constructor(actx, out) {
    this.actx = actx;
    this.out = gain(actx, 0.0001);
    this.out.connect(out);
    // The pumping that makes it breathe with the kick.
    this.pump = gain(actx, 1);
    this.pump.connect(this.out);
    this.drums = gain(actx, 1);
    this.drums.connect(this.out);
    this.echo = actx.createDelay(1);
    this.echo.delayTime.value = 0.4;
    const fb = gain(actx, 0.38);
    const tone = biquad(actx, 'lowpass', 2600, 0.6);
    this.echo.connect(tone);
    tone.connect(fb);
    fb.connect(this.echo);
    tone.connect(this.pump);
    this.kind = null;
    this.heat = 0;
    this.step = 0;
    this.next = 0;
    const n = (this.noise = actx.createBuffer(1, actx.sampleRate / 2, actx.sampleRate));
    const d = n.getChannelData(0);
    let x = 7;
    for (let i = 0; i < d.length; i++) d[i] = ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1;
  }

  play(kind) {
    if (this.kind === kind) return;
    this.kind = kind;
    this.step = 0;
    this.next = this.actx.currentTime + 0.12;
    this.beat = 60 / (kind === 'fight' ? 118 : 92) / 4;
    this.echo.delayTime.value = this.beat * 3;
    this.out.gain.setTargetAtTime(1, this.actx.currentTime, kind === 'fight' ? 0.1 : 0.8);
  }

  _tone(type, note, t, len, level, cut, out, detune = 0, attack = 0.005) {
    const a = this.actx;
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = hz(note);
    o.detune.value = detune;
    const f = biquad(a, 'lowpass', cut, 1.2);
    f.frequency.setValueAtTime(cut, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), t + len);
    const g = gain(a, 0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setValueAtTime(level, t + Math.max(attack, len * 0.6));
    g.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(f);
    f.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
    return g;
  }

  _hiss(t, len, level, freq, type = 'highpass') {
    const a = this.actx;
    const s = a.createBufferSource();
    s.buffer = this.noise;
    const f = biquad(a, type, freq, 0.8);
    const g = gain(a, 0);
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(f);
    f.connect(g);
    g.connect(this.drums);
    s.start(t, (this.step % 7) * 0.02, len + 0.02);
  }

  _kick(t) {
    const a = this.actx;
    const o = a.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    const g = gain(a, 0);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    o.connect(g);
    g.connect(this.drums);
    o.start(t);
    o.stop(t + 0.28);
    this.pump.gain.setValueAtTime(0.35, t);
    this.pump.gain.linearRampToValueAtTime(1, t + this.beat * 3.4);
  }

  _step(t) {
    const s = this.step;
    const bar = Math.floor(s / 16);
    const q = s % 16;
    const [root, notes] = CHORDS[Math.floor(bar / 2) % CHORDS.length];
    const fight = this.kind === 'fight';
    const heat = this.heat;
    if (s % 32 === 0) {
      const len = this.beat * 33;
      for (const n of notes) {
        this._tone('sawtooth', n, t, len, 0.026, 1500, this.pump, -9, 0.5);
        this._tone('sawtooth', n, t, len, 0.026, 1500, this.pump, 9, 0.5);
      }
    }
    if (fight) {
      const oct = q % 4 === 2 ? 12 : 0;
      this._tone('sawtooth', root + oct, t, this.beat * 0.92, 0.21, 460 + heat * 900 + (q % 4 === 0 ? 300 : 0), this.pump);
      if (q % 4 === 0) this._kick(t);
      if (q === 4 || q === 12) {
        this._hiss(t, 0.22, 0.34, 1700, 'bandpass');
        this._hiss(t, 0.14, 0.12, 5200);
      }
      if (q % 2 === 0) this._hiss(t, q % 4 === 2 ? 0.1 : 0.035, 0.1, 8200);
      if (heat > 0.25) {
        const g = this._tone('square', notes[ARP[q]] + 12, t, this.beat * 0.8, 0.035 + heat * 0.035, 1700 + heat * 2600, this.pump);
        if (q % 3 === 0) g.connect(this.echo);
      }
      if (heat > 0.6 && bar % 4 === 3 && q >= 12) this._hiss(t, 0.09, 0.2, 2400, 'bandpass');
    } else {
      if (q % 8 === 0) this._tone('sawtooth', root, t, this.beat * 7, 0.15, 420, this.pump, 0, 0.02);
      if (bar % 8 >= 4) for (const [at, n, len] of LEAD) if (s % 32 === at) this._tone('triangle', n, t, this.beat * len, 0.09, 2600, this.pump, 0, 0.03).connect(this.echo);
      if (q % 2 === 0) this._tone('triangle', notes[ARP[q]] + 12, t, this.beat * 1.5, 0.028, 2200, this.pump).connect(this.echo);
    }
  }

  /** Writes a little ahead of the clock. A long hitch skips notes, it never piles them up. */
  update(heat) {
    if (!this.kind) return;
    this.heat += (heat - this.heat) * 0.02;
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
