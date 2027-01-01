// The orchestra (seamless loops) and one strip of effects. Slow motion bends the music down and closes the top, like a tape.
const V = '?v=4';
export class Sound {
  constructor() { this.on = true; this.cur = null; this.buf = {}; this.k = 0; this.want = null; this.rate = 1; this.loops = {}; }
  async unlock() {
    if (this.ctx) { this.ctx.resume(); return; } const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = C.createGain(); this.out.gain.value = this.on ? 1 : 0; const c = C.createDynamicsCompressor(); c.threshold.value = -9; c.ratio.value = 5; c.attack.value = .004; c.release.value = .16; this.out.connect(c).connect(C.destination);
    this.mg = C.createGain(); this.mg.gain.value = .85; this.lp = C.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = .4; this.lp.connect(this.mg).connect(this.out); this.sg = C.createGain(); this.sg.gain.value = .62; this.sg.connect(this.out); C.resume();
    this.get('sfx.mp3').then(b => this.sb = b); fetch('a/sfx.json' + V).then(r => r.json()).then(j => this.map = j); if (this.want) this.music(this.want);
  }
  get(n) { return this.buf[n] ||= fetch('a/' + n + V).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b)).catch(() => null); }
  vol() { if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, .03); }
  hush(k) { if (this.ctx) this.mg.gain.setTargetAtTime(k ? .22 : .85, this.ctx.currentTime, .12); }
  play(n, v = 1, r = 1, pan = 0) {
    if (!this.sb || !this.map || !this.on) return; if (n === 'gasp' || n === 'sad' || n === 'catch') { const w = this.ctx.currentTime; if (w - (this.vt || -9) < .7) return; this.vt = w; r *= .94 + Math.random() * .12; } if (n === 'step') n += Math.floor(Math.random() * 4); else if (n === 'istep') n += Math.floor(Math.random() * 3); const m = this.map[n]; if (!m) return; const C = this.ctx, s = C.createBufferSource(), g = C.createGain(); s.buffer = this.sb; s.playbackRate.value = r * (.55 + .45 * Math.min(1, this.rate)); g.gain.value = v; if (pan && C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = pan; s.connect(g).connect(p).connect(this.sg); } else s.connect(g).connect(this.sg); s.start(0, m[0] + .026, m[1]); return s;
  }
  async music(n) {
    this.want = n; if (!this.ctx) return; if (!n) { const o = this.cur, t = this.ctx.currentTime; if (o) { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, .3); o.s.stop(t + 1.6); this.cur = null; } return; } const L = { run: 32, owl: 24, ice: 24, road: 24, tree: 24, title: 16, home: 16 }[n] ?? 24, b = await this.get(`m_${n}.mp3`); if (!b || this.want !== n || (this.cur && this.cur.n === n)) return; const C = this.ctx, t = C.currentTime, s = C.createBufferSource(), g = C.createGain(); s.buffer = b; s.loop = true; s.loopStart = .25; s.loopEnd = Math.min(b.duration - .01, .25 + L); s.playbackRate.value = this.rate; g.gain.value = 0; g.gain.linearRampToValueAtTime(1, t + (this.cur ? .5 : .08)); s.connect(g).connect(this.lp); s.start(t, .25); const o = this.cur; if (o) { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, .25); o.s.stop(t + 1.4); } this.cur = { n, s, g };
  }
  slow(k) { this.sl = k; }
  step(dt, G) { if (!this.ctx) return; const want = Math.max(.5, Math.min(1, .42 + .58 * G.ts)); this.rate += (want - this.rate) * Math.min(1, dt * 14); if (this.cur) this.cur.s.playbackRate.value = this.rate; const f = this.wet ? 420 : 20000 * Math.pow(this.rate, 5.2); this.lp.frequency.value += (f - this.lp.frequency.value) * Math.min(1, dt * 16); }
}
