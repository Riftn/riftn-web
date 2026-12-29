// How she handles in the air. She banks into it, dives for speed and spends it climbing, and two quick taps to one side roll her right over.
import { V3, clamp, lerp, smooth, damp } from './gfx.js';
const TAU = Math.PI * 2, ease = u => u * u * (3 - 2 * u), RT = .52;
export class Wing {
  constructor(G) { this.G = G; this.reset(); }
  reset() { this.bk = this.pt = this.cr = this.dd = 0; this.ru = 1; this.rd = 1; this.tl = this.tr = -9; this.L = this.R = 0; this.cx = this.ch = null; this.wa = this.wb = null; this.ab = null; this.q = 0; }
  // over she goes. d: 1 to her left, -1 to her right
  spin(d, quiet) { if (this.ru < 1) return; const G = this.G; this.ru = 0; this.rd = d; G.sfx('whoosh', quiet ? .5 : .85, 1.25); G.sfx('glide', .4, 1.2); }
  get roll() { return this.bk - this.rd * TAU * ease(this.ru < 1 ? this.ru : 0); }
  get rolling() { return this.ru < 1; }
  // two taps the same way inside a quarter of a second, or a flick of the thumb
  taps(dt, ok = 1) { const G = this.G, I = G.inp, L = I.l || I.ax > .8 ? 1 : 0, R = I.r || I.ax < -.8 ? 1 : 0; if (L && !this.L) { if (ok && G.rt - this.tl < .28) { this.spin(1); this.tl = -9; } else this.tl = G.rt; } if (R && !this.R) { if (ok && G.rt - this.tr < .28) { this.spin(-1); this.tr = -9; } else this.tr = G.rt; } this.L = L; this.R = R; if (this.ru < 1) this.ru = Math.min(1, this.ru + dt / RT); }
  // V: how fast she goes when she is doing nothing. o: side, lo and hi are as far as she may go
  step(dt, V, o) {
    const G = this.G, p = G.pl, I = G.inp, d = dt / Math.max(.5, G.ts), q = clamp(I.l - I.r + I.ax, -1, 1), was = p.v; this.taps(d); const ro = this.ru < 1 ? Math.sin(Math.PI * this.ru) : 0;
    let w = q * (23 + .12 * Math.max(0, p.v - 40)); if (I.abs !== null) w = clamp((I.abs - p.x) * 9, -26, 26); w += this.rd * 17 * ro; p.vx = damp(p.vx, w, 7.5, d); p.x += p.vx * d; if (Math.abs(p.x) > o.side) { p.x = Math.sign(p.x) * o.side; p.vx *= .3; }
    if (I.dk > 0) { I.dk = 0; this.dv = .5; G.sfx('whoosh', .6, .9); } this.dv = Math.max(0, (this.dv || 0) - dt); const y = clamp((I.ay || 0) + (I.u ? 1 : 0) - (I.d || this.dv > 0 ? 1 : 0), -1, 1), rich = Math.max(0, p.v - V); let vh = y > 0 ? y * (15 + .55 * rich) : y < 0 ? y * 25 : p.h > lerp(o.lo, o.hi, .7) ? -3 : -.5;
    // she pulls out of it over the ground, and flattens off at the top
    vh = clamp(vh, -(p.h - o.lo) * 6 - .3, (o.hi - p.h) * 5 + .3); p.vh = damp(p.vh, vh, 6.5, dt); p.h = clamp(p.h + p.vh * dt, Math.min(o.lo, p.h + 14 * dt), Math.max(o.hi, p.h - 9 * dt));
    const want = V - p.vh * .62 + 9 * ro + (o.push || 0); p.v = damp(p.v, want, want > p.v ? 2.8 : 1.15, dt); this.ac = damp(this.ac || 0, (p.v - was) / Math.max(dt, 1e-4), 4, dt); if (ro > .1) p.inv = Math.max(p.inv, .12);
    this.bk = damp(this.bk, clamp(-p.vx * .052, -1.25, 1.25), 9, d); this.pt = damp(this.pt, clamp(p.vh * .034, -.75, .55), 9, d); this.trail(V, o);
    if (p.v > V + 9) G.shk = Math.max(G.shk, .03); if (y < 0 && !this.wd && p.vh < -14) { this.wd = 1; G.sfx('swoop', .35, 1.3); } if (p.vh > -4) this.wd = 0;
  }
  // thin lines of torn air off both hands when she turns hard, and a wake of whatever she skims over
  trail(V, o) {
    const G = this.G, p = G.pl, S = G.S, k = clamp((Math.abs(this.bk) - .55) * 2.2 + (this.ru < 1 ? 1 : 0) + (p.v - V - 7) * .12); const r = this.roll, a = [1, -1].map(e => S.track.w(p.s + .3, p.x + e * 1.05 * Math.cos(r), p.h + .85 + e * 1.05 * Math.sin(r) * -1 + S.top(p.s, p.x))); if (k > .05 && this.wa) a.forEach((w, i) => { const f = this.wa[i], n = Math.min(8, Math.ceil(f.distanceTo(w) / .42)); for (let j = 0; j < n; j++) G.puffs.put(f.clone().lerp(w, (j + 1) / n), [0, 0, 0], .34, .16 + .10 * k, 0, .34 * k); }); this.wa = a;
    if (p.h < o.lo + 1.3 && o.skim) { const t = S.track.t(p.s), l = S.track.l(p.s), n = Math.random() < .8 ? 2 : 1; for (let j = 0; j < n; j++) { const e = Math.random() < .5 ? 1 : -1, w = S.track.w(p.s - .6 - Math.random(), p.x + e * .8, o.skim(p.s, p.x) + .1); G.puffs.burst(w, 1, 1, .8, .8, 0, [t.x * p.v * .25 + l.x * e * 5, t.y * p.v * .25 + l.y * e * 5, 2.6], .36, .4); } }
  }
  // the picture hangs on behind, late into every turn, and leans over with her. e holds the springs: a round her, d back, z up, y where it looks
  cam(dt, e, o) {
    const G = this.G, p = G.pl, S = G.S, tall = G.tall, k = o.k || 3.4; if (this.cx === null) { this.cx = p.x; this.ch = p.h; this.tp = S.top(p.s, p.x); } this.tp = damp(this.tp, S.top(p.s, p.x), 7, dt); this.cx = damp(this.cx, p.x, 7.5, dt); this.ch = damp(this.ch, p.h, 9, dt); this.cr = damp(this.cr, clamp(p.vx * .017, -.40, .40), 5, dt); this.dd = damp(this.dd, clamp((this.ac || 0) * .05, -.9, 1.5), 3, dt); const v = clamp((p.v - 40) / 50), a = G.spr(e, 'a', 0, k, dt), d = G.spr(e, 'd', (tall ? 7.6 : 6.5) - 1.0 * v, 3, dt) + this.dd * Math.max(0, Math.cos(a)), z = G.spr(e, 'z', 1.95, 3, dt), y = G.spr(e, 'y', .3, 3, dt), f = G.spr(e, 'f', (tall ? 80 : 70) + 16 * v, 3, dt), ca = Math.cos(a), sa = Math.sin(a), fr = Math.max(0, ca), kx = o.kx ?? .9;
    return [S.track.w(p.s - d * ca, lerp(p.x, this.cx, fr) * kx + d * sa, lerp(p.h, this.ch, fr) + this.tp + z - p.vh * .055), S.track.w(p.s + 9 * fr, (p.x * .55 + this.cx * .45) * lerp(1, .94, fr) + p.vx * .07 * fr, p.h * lerp(1, .96, fr) + this.tp + y + p.vh * .13), f, o.hard || 14, this.cr];
  }
}
