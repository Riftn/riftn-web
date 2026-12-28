// On the wing: left and right, up and down, faster all the time. Any place in the air uses this.
import { THREE, V3, clamp, lerp, smooth, damp } from './gfx.js';
const up = new V3(0, 0, 1);
// o: v0, v1 how fast at each end, lo, hi, side: how far she may go, warm: s where it starts to count
export function flyer(S, o = {}) {
  const G = S.G, lo = o.lo ?? .6, hi = o.hi ?? 14, sd = o.side ?? 8.4; S.fob = []; S.sky = 1; S.half = () => sd; S.solid = () => true; S.noGift = 1; S.haz = []; S.glide = true; S.ledge = 0;
  // from: she comes in with a push of her own, and the picture swings round behind her from wherever it was
  S.fly = (from = 0) => {
    const p = G.pl, C = G.cam, e = {}; p.on = false; p.duck = p.skid = 0; p.glide = 1; p.inv = from ? 2.2 : 1.2; p.air = 1; let vh = from ? 9 : 0, r = 0, dive = 0, out = 0, wing = 0; G.tsT = 1; if (!from) p.h = clamp(p.h, 5, 9);
    if (from) { const w = S.track.w(p.s, p.x, p.h), t = S.track.t(p.s), l = S.track.l(p.s), d = C.p.clone().sub(w); t.z = 0; t.normalize(); const x = -d.dot(t), y = d.dot(l); e.a = Math.atan2(y, x); if (e.a < -2.6) e.a += 6.2832; e.d = Math.hypot(x, y); e.z = d.z; e.f = C.f; e.y = 0; }
    G.scr = { t: 0, own: 1, leap: 1, sky: 1, clip: () => r < .32 && from ? ['air', .1 + r] : ['glide', G.t * .8], mat: m => G.mat(m, p.s, p.x, p.h, p.yaw, clamp(vh * .035, -.5, .4) + S.track.t(p.s).z * .35, clamp(-p.vx * .055, -.8, .8), 1, 1), step: dt => {
      const I = G.inp, S1 = S.end; r += dt; p.air += dt; p.inv -= dt; const V = lerp(o.v0 ?? 42, o.v1 ?? 56, clamp(p.s / S1)) * G.spd; p.V = V; p.v = damp(p.v, V - vh * .5 + 7 * dive - S.track.t(p.s).z * 9, 2, dt); p.s += p.v * dt; const q = clamp(I.l - I.r + I.ax, -1, 1); let w = q * 14; if (I.abs !== null) w = clamp((I.abs - p.x) * 7, -16, 16); const k = Math.max(.5, G.ts); p.vx = damp(p.vx, w, 6, dt / k); p.x = clamp(p.x + p.vx * dt / k, -sd, sd); if (I.dk > 0) { I.dk = 0; dive = .55; G.sfx('whoosh', .5); } dive = Math.max(0, dive - dt);
      const wv = I.u ? 9.5 : I.d || dive > 0 ? -13 : (p.h > hi * .62 ? -1.6 : -.7); vh = damp(vh, wv, 5, dt); p.h = clamp(p.h + vh * dt, from ? Math.min(lo, r * 3) : lo, hi); if (p.h <= lo && r > .4 || p.h >= hi) vh *= .6; p.vh = vh; wing += dt; if (wing > 5) { wing = 0; G.sfx('glide', .35); }
      if (p.inv <= 0) for (const b of S.fob) { if (b.off || Math.abs(p.s + .5 - b.s) > b.d || Math.abs(p.x - b.x) > b.r || p.h > b.h1 || p.h + .8 < b.h0) continue; const h = p.h; G.hit(b); if (G.mode !== 'play') return; p.h = h; p.on = false; p.v = Math.min(p.v, 26); p.inv = 1.8; break; } if (G.mode !== 'play' || G.scr?.sky !== 1) return;
      G.nmT = (G.nmT || 0) - dt; if (p.inv <= 0 && G.nmT <= 0) for (const b of S.fob) { const ds = p.s - b.s; if (b.seen || b.off || ds < .5 || ds > 2.6) continue; b.seen = 1; const mx = b.kind === 'over' ? Math.max(b.h0 - p.h - .7, p.h - b.h1) : Math.abs(p.x - b.x) - b.r; if (mx > 0 && mx < 1.1) { G.close(b); break; } }
      if (p.s > G.check + 160 && p.inv <= 0) G.check = p.s; if (p.s > S1 && !out) { out = 1; G.scr = null; G.done = 1; G.tsT = 1; p.h = Math.max(p.h, 4.5); G.finish(); return; } S.fair?.(dt, p); G.take(dt);
    }, cam: dt => { const v = clamp(p.v / 60), tall = G.tall, k = from ? 2.5 : 3.4, a = G.spr(e, 'a', 0, k, dt), d = G.spr(e, 'd', (tall ? 7.4 : 6.3) - .9 * v, 3, dt), z = G.spr(e, 'z', 1.95, 3, dt), y = G.spr(e, 'y', .3, 3, dt), f = G.spr(e, 'f', (tall ? 80 : 71) + clamp((p.v - 40) * .5, 0, 12), 3, dt), ca = Math.cos(a), sa = Math.sin(a), T = S.track.t(p.s), P = S.track.w(p.s - d * ca, p.x * .74 + d * sa, p.h + z - vh * .05), A = S.track.w(p.s + 9 * Math.max(0, ca), p.x * .88, p.h * lerp(1, .95, Math.max(0, ca)) + y + vh * .12); return [P, A, f, from && r < 1.5 ? 20 : 11, clamp(p.vx * .014, -.2, .2)]; } };
  };
  const re = S.retry; S.retry = s => { re?.(s); G.pl.h = 7; S.fly(); }; return S;
}
