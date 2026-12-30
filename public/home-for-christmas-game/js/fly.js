// On the wing: left and right, up and down, faster all the time. Any place in the air uses this.
import { THREE, V3, clamp, lerp, smooth, damp } from './gfx.js';
const up = new V3(0, 0, 1);
// o: v0, v1 how fast at each end, lo, hi, side: how far she may go, warm: s where it starts to count
export function flyer(S, o = {}) {
  const G = S.G, lo = o.lo ?? .6, hi = o.hi ?? 14, sd = o.side ?? 8.4, W = G.wing; S.fob = []; S.sky = 1; S.half = () => sd; S.solid = () => true; S.noGift = 1; S.haz = []; S.glide = true; S.ledge = 0;
  // from: she comes in with a push of her own, and the picture swings round behind her from wherever it was
  S.fly = (from = 0) => {
    const p = G.pl, C = G.cam, e = {}; p.on = false; p.duck = p.skid = 0; p.glide = 1; p.inv = from ? 2.2 : 1.2; p.air = 1; let r = 0, out = 0, wing = 0; W.reset(); p.vh = from ? 9 : 0; G.tsT = 1; if (!from) p.h = clamp(p.h, 5, 9);
    if (from) { const w = S.track.w(p.s, p.x, p.h), t = S.track.t(p.s), l = S.track.l(p.s), d = C.p.clone().sub(w); t.z = 0; t.normalize(); const x = -d.dot(t), y = d.dot(l); e.a = Math.atan2(y, x); if (e.a < -2.6) e.a += 6.2832; e.d = Math.hypot(x, y); e.z = d.z; e.f = C.f; e.y = 0; }
    G.scr = { t: 0, own: 1, leap: 1, sky: 1, wing: 1, clip: () => r < .32 && from ? ['air', .1 + r] : ['glide', G.t * .8], mat: m => G.mat(m, p.s, p.x, p.h, p.yaw, W.pt + S.track.t(p.s).z * .35, W.roll, 1, 1), step: dt => {
      const S1 = S.end; r += dt; p.air += dt; p.inv -= dt; const V = lerp(o.v0 ?? 42, o.v1 ?? 56, clamp(p.s / S1)) * G.spd; p.V = V; W.step(dt, V, { side: sd, lo: from ? Math.min(lo, r * 3) : lo, hi, push: -S.track.t(p.s).z * 9, skim: S.skim }); p.s += p.v * dt; wing += dt; if (wing > 5) { wing = 0; G.sfx('glide', .35); }
      if (p.inv <= 0) for (const b of S.fob) { if (b.off || Math.abs(p.s + .5 - b.s) > b.d || Math.abs(p.x - b.x) > b.r || p.h > b.h1 || p.h + .8 < b.h0) continue; const h = p.h; G.hit(b); if (G.mode !== 'play') return; p.h = h; p.on = false; p.v = Math.min(p.v, 32); p.inv = 1.8; break; } if (G.mode !== 'play' || G.scr?.sky !== 1) return;
      G.nmT = (G.nmT || 0) - dt; if (p.inv <= 0 && G.nmT <= 0) for (const b of S.fob) { const ds = p.s - b.s; if (b.seen || b.off || ds < .5 || ds > 2.6) continue; b.seen = 1; const mx = b.kind === 'over' ? Math.max(b.h0 - p.h - .7, p.h - b.h1) : Math.abs(p.x - b.x) - b.r; if (mx > 0 && mx < 1.1) { G.close(b); break; } }
      if (p.s > G.check + 160 && p.inv <= 0) G.check = p.s; if (p.s > S1 && !out) { out = 1; G.scr = null; G.done = 1; G.tsT = 1; p.h = Math.max(p.h, 4.5); G.finish(); return; } S.fair?.(dt, p); G.take(dt);
    }, cam: dt => { const c = W.cam(dt, e, { k: from ? 2.5 : 3.4, hard: from && r < 1.5 ? 20 : 14 }); return c; } };
  };
  const re = S.retry; S.retry = s => { re?.(s); G.pl.h = 7; S.fly(); }; return S;
}
