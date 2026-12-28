/**
 * AUDIO / AMBIENCE
 *
 * Wind through leaves, a low rumble, and what lives here: birds by day, insects
 * after dark, old steel that creaks now and then.
 * Everything is driven by audio-rate LFOs
 * rather than per-frame JS automation, so the beds cost nothing on the main
 * thread, and every scheduled event's time, position, pitch and level comes from
 * ctx.rng — the beds are literally never in the same state twice, which is what
 * kills the "looping wav" tell.
 *
 * The beds also react to the space probe: walking inside drops the wind and
 * closes a lowpass over the outdoor content, which is a huge part of why a
 * doorway feels like a doorway.
 */

import { ad, biquad, clamp, gain, lerp, osc, series, struckResonator, sweep } from './dsp.js';

export class Ambience {
  constructor(actx, bank, mixer, field, rng) {
    this.actx = actx;
    this.bank = bank;
    this.mixer = mixer;
    this.field = field;
    this.rng = rng;
    this.nodes = [];
    this.started = false;
    this.enclosure = 0;
    this._timers = { gust: 2, volley: 4, boom: 18, oneshot: 6, chatter: 25 };
  }

  /** Build the beds. Called once, after the graph is live. */
  start() {
    if (this.started) return;
    const { actx, bank, rng } = this;
    this.started = true;

    const bus = this.mixer.bus('ambience');
    const outdoorLP = biquad(actx, 'lowpass', 20000, 0.6);
    const outdoorGain = gain(actx, 1);
    series(outdoorLP, outdoorGain).connect(bus);
    this._outdoorLP = outdoorLP;
    this._outdoorGain = outdoorGain;
    this.nodes.push(outdoorLP, outdoorGain);

    // A little of the bed goes through the reverb so interiors get a wash of
    // outside noise rather than a dead room.
    const sendTap = gain(actx, 0.03);
    outdoorGain.connect(sendTap);
    sendTap.connect(this.mixer.reverbSend);
    this.nodes.push(sendTap);

    /* ---- wind: two decorrelated brown-noise layers ---------------- */
    this._windGain = gain(actx, 0.5);
    this._windGain.connect(outdoorLP);
    this.nodes.push(this._windGain);
    for (let i = 0; i < 2; i++) {
      const src = bank.source('brown', rng, rng.range(0.82, 1.15), true);
      const lp = biquad(actx, 'lowpass', rng.range(260, 520), 0.6);
      const hp = biquad(actx, 'highpass', 40, 0.7);
      const g = gain(actx, 0.5);
      const pan = actx.createStereoPanner();
      pan.pan.value = i === 0 ? -0.55 : 0.55;
      series(src, hp, lp, g, pan).connect(this._windGain);
      src.start(0, src._offset);

      // Two incommensurate LFOs per layer: the sum never repeats audibly.
      this._lfo(0.041 + i * 0.017, rng.range(0.18, 0.3), g.gain);
      this._lfo(0.0917 + i * 0.031, rng.range(0.08, 0.16), g.gain);
      this._lfo(0.037 + i * 0.023, rng.range(80, 170), lp.frequency);
      this.nodes.push(src, lp, hp, g, pan);
      this._windLayers ??= [];
      this._windLayers.push({ g, lp });
    }

    /* ---- wind whistle through edges and wires --------------------- */
    {
      const src = bank.source('white', rng, 1, true);
      const bp = biquad(actx, 'bandpass', 820, 7);
      const g = gain(actx, 0.012);
      series(src, bp, g).connect(this._windGain);
      src.start(0, src._offset);
      this._lfo(0.053, 640, bp.frequency);
      this._lfo(0.071, 0.011, g.gain);
      this.nodes.push(src, bp, g);
    }

    /* ---- leaves: thousands of small dry touches ------------------- */
    {
      const src = bank.source('pink', rng, 1.3, true);
      const lp = biquad(actx, 'lowpass', 6800, 0.5);
      const hp = biquad(actx, 'highpass', 1900, 0.6);
      const g = gain(actx, 0.05);
      series(src, hp, lp, g).connect(outdoorLP);
      src.start(0, src._offset);
      this._lfo(0.023, 0.025, g.gain);
      this._lfo(0.0311, 1500, lp.frequency);
      this._lfo(0.21, 0.012, g.gain);
      this.nodes.push(src, lp, hp, g);
      this._leafGain = g;
    }

    /* ---- low rumble: sub-100 Hz, always there ------------- */
    {
      const src = bank.source('brown', rng, 0.7, true);
      const lp = biquad(actx, 'lowpass', 105, 0.9);
      const g = gain(actx, 0.05);
      series(src, lp, g).connect(outdoorLP);
      src.start(0, src._offset);
      this._lfo(0.0137, 0.035, g.gain);
      this.nodes.push(src, lp, g);
      this._warGain = g;
    }

    this._reseedTimers();
  }

  /** Attach a slow oscillator to an AudioParam. */
  _lfo(freq, depth, param) {
    const o = osc(this.actx, 'sine', freq);
    const g = gain(this.actx, depth);
    o.connect(g);
    g.connect(param);
    o.start(this.rng.range(0, 10)); // random phase so nothing lines up
    this.nodes.push(o, g);
    return o;
  }

  _reseedTimers() {
    const r = this.rng;
    this._timers.gust = r.range(4, 14);
    this._timers.life = r.range(1, 3);
    this._timers.creak = r.range(12, 30);
  }

  /** Outdoor content is filtered and dropped when the listener is enclosed. */
  setEnclosure(v) {
    this.enclosure = clamp(v, 0, 1);
    if (!this.started) return;
    const t = this.actx.currentTime;
    this._outdoorLP.frequency.setTargetAtTime(lerp(20000, 620, this.enclosure), t, 0.6);
    this._outdoorGain.gain.setTargetAtTime(lerp(1, 0.45, this.enclosure), t, 0.6);
    if (this._windGain) this._windGain.gain.setTargetAtTime(lerp(0.5, 0.12, this.enclosure), t, 0.8);
  }

  update(dt) {
    if (!this.started) return;
    const r = this.rng;
    const T = this._timers;

    T.gust -= dt;
    if (T.gust <= 0) {
      T.gust = r.range(5, 16);
      this._gust();
    }
    T.life -= dt;
    if (T.life <= 0) {
      T.life = this.night ? r.range(0.5, 1.6) : r.range(0.8, 4.5);
      if (this.night) this._cricket();
      else this._bird();
    }
    T.creak -= dt;
    if (T.creak <= 0) {
      T.creak = r.range(14, 40);
      this._creak();
    }
  }

  /** A place for one small sound, somewhere around you. */
  _spot(level) {
    const pan = this.actx.createStereoPanner();
    pan.pan.value = this.rng.signed() * 0.9;
    const g = gain(this.actx, level * lerp(1, 0.4, this.enclosure));
    g.connect(pan);
    pan.connect(this._outdoorLP);
    setTimeout(() => pan.disconnect(), 6000);
    return g;
  }

  _voice(out, type, t, from, to, len, level) {
    const o = osc(this.actx, type, from);
    const g = gain(this.actx, 0);
    sweep(o.frequency, t, from, to, len);
    ad(g.gain, t, level, len * 0.25, len * 0.75);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + len * 1.5 + 0.05);
  }

  /** One of three songs: a trill, two falling notes, a dove far off. */
  _bird() {
    const r = this.rng;
    const t = this.actx.currentTime + 0.05;
    const kind = r.int(0, 2);
    const out = this._spot(r.range(0.012, 0.045));
    if (kind === 0) {
      const f = r.range(3200, 5200);
      const n = r.int(4, 11);
      for (let i = 0; i < n; i++) this._voice(out, 'sine', t + i * 0.085, f * (1 + (i % 2) * 0.12), f * 0.9, 0.06, 1);
    } else if (kind === 1) {
      const f = r.range(2400, 3600);
      this._voice(out, 'sine', t, f * 1.25, f * 1.2, 0.22, 1);
      this._voice(out, 'sine', t + 0.3, f, f * 0.93, 0.34, 1);
    } else {
      const f = r.range(430, 560);
      for (const [at, k, len] of [[0, 1, 0.3], [0.42, 1.12, 0.55], [1.08, 1, 0.34], [1.5, 1, 0.34]]) this._voice(out, 'sine', t + at, f * k, f * k * 0.96, len, 1.3);
    }
  }

  _cricket() {
    const r = this.rng;
    const t = this.actx.currentTime + 0.05;
    const out = this._spot(r.range(0.006, 0.02));
    const f = r.range(3900, 4700);
    const n = r.int(3, 7);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) this._voice(out, 'triangle', t + i * 0.19 + k * 0.032, f, f, 0.022, 1);
  }

  /** A sign, a car roof, a stair that has rusted for thirty years. */
  _creak() {
    const r = this.rng;
    const t = this.actx.currentTime + 0.05;
    const out = this._spot(r.range(0.01, 0.03));
    const f = r.range(260, 620);
    this._voice(out, 'sawtooth', t, f, f * r.range(1.1, 1.5), r.range(0.4, 0.9), 0.5);
    this._voice(out, 'sawtooth', t + 0.7, f * 1.3, f * 0.95, r.range(0.4, 0.8), 0.35);
  }

  /** A gust: level swell plus the lowpass opening as the air speeds up. */
  _gust() {
    const t = this.actx.currentTime;
    const r = this.rng;
    const dur = r.range(2.2, 6.5);
    const strength = r.range(0.25, 1) * lerp(1, 0.25, this.enclosure);
    for (const l of this._windLayers ?? []) {
      const peak = 0.5 + 0.5 * strength * r.range(0.7, 1.2);
      l.g.gain.setTargetAtTime(peak, t + r.range(0, 0.5), dur * 0.28);
      l.g.gain.setTargetAtTime(0.5, t + dur * 0.55, dur * 0.4);
      const f = l.lp.frequency.value;
      l.lp.frequency.setTargetAtTime(f * (1 + strength * 0.9), t, dur * 0.3);
      l.lp.frequency.setTargetAtTime(f, t + dur * 0.6, dur * 0.5);
    }
  }

  dispose() {
    for (const n of this.nodes) {
      try { n.stop?.(); } catch { /* not a source */ }
      n.disconnect();
    }
    this.nodes.length = 0;
    this.started = false;
  }
}
