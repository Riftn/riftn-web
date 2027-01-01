// A jump that falls just short: she catches the edge with both front paws, hangs there kicking, and pulls herself and the babies up over it.
import { THREE, V3, clamp, lerp, smooth } from './gfx.js';
const M4 = THREE.Matrix4, Qn = THREE.Quaternion, REACH = 4.4, LOW = -3.9, HANG = -1.75, STAND = 1.5, one = new V3(1, 1, 1);
// called on the way down, below the ground: true when there was an edge to catch
export function ledge(G) {
  const p = G.pl, S = G.S; if (G.scr || (S.sky && p.s > S.sky - 6) || S.air || S.climb || S.grab === false || G.done || G.mode !== 'play' || G.gift.t.fly > 0 || p.dive || p.h < LOW || S.solid(p.s, p.x)) return false;
  let e = -1; for (let d = .15; d <= REACH; d += .15) if (S.solid(p.s + d, p.x)) { e = p.s + d; break; }
  if (e < 0 || !S.solid(e + 1, p.x) || !S.solid(e + STAND, p.x)) return false;
  const at = (e - p.s) / Math.max(6, p.v), h = p.h + p.vh * at; if (h > -1.5) return false;      // high enough: she lands on her own feet
  hang(G, e); return true;
}
function hang(G, e) {
  const p = G.pl, S = G.S, K = G.KM, x = p.x, s0 = p.s, h0 = p.h, A0 = .10, T1 = .34, T2 = .46, T3 = .24, soft = S.slip ? 1.25 : 1, y0 = p.yaw || 0; let u = 0, stage = 0, kick = 0, from = null, d = 0;
  p.vh = 0; p.on = false; p.glide = 0; p.duck = p.skid = 0; p.vx = 0; p.soft = 0; G.inp.buf = 0;
  const E = S.track.w(e + .16, x, S.top(e + .5, x) + .03), t = S.track.t(e).clone(), l = S.track.l(e).clone(), up = new V3(0, 0, 1); t.z = 0; t.normalize(); l.crossVectors(up, t).normalize();
  const g = () => u < A0 ? 0 : u < A0 + T1 ? 1 : u < A0 + T1 + T2 ? 2 : 3, pull = () => clamp((u - A0 - T1) / T2), over = () => clamp((u - A0 - T1 - T2 * .62) / (T3 + T2 * .38));
  const wrist = m => { const a = new V3(), i = K.ix.wrL * 3, j = K.ix.wrR * 3; return a.set((m.P[i] + m.P[j]) / 2, (m.P[i + 1] + m.P[j + 1]) / 2, (m.P[i + 2] + m.P[j + 2]) / 2); };
  G.scr = { t: 0, own: 1, hold: 1, solid: 1,
    // the climb has one place where both front paws lie flat ahead of her: she hangs from there, and from there on it pulls
    clip: () => over() > .30 ? ['run', p.ph] : ['climb', stage < 2 ? .90 + .05 * Math.sin(kick * 15) : .90 + .32 * smooth(0, 1, pull())],
    step: dt => {
      const I = G.inp; I.buf -= dt; if (I.buf > 0) { I.buf = 0; d = Math.min(1, d + .5); } u += dt / soft * (1 + d); kick += dt; p.inv = Math.max(p.inv, .5); p.air = 0; const q = g();
      if (q !== stage) { stage = q; if (q === 1) { G.sfx('claw', .35, 1.25); G.sfx('land', .35, 1.2); G.shake(.16); G.puffs.burst(S.at(e + .1, x, .12), 16, 3, .26, .6, 0, [t.x * -2, t.y * -2, .6], .8, .8); G.puffs.burst(S.at(e + .1, x, .05), 9, 3.4, .06, .7, 1); } if (q === 2) { G.sfx('gasp', .35, .9); G.puffs.burst(S.at(e + .1, x, .1), 9, 2.4, .22, .5, 0, [0, 0, 1], .8, .6); } if (q === 3) { G.sfx('land', .3); G.feet(8, 2.6, .6); } }
      const c = smooth(0, A0, u), r = pull(), o = over(); p.s = lerp(lerp(s0, e - .55, c), e + STAND, smooth(0, 1, o)); p.h = lerp(lerp(h0, HANG, c), 0, smooth(0, 1, Math.max(r * .8, o))); p.v = lerp(lerp(p.v, 0, c), 15, smooth(.2, 1, o)); p.x = x; p.ph += 15 * dt / 16;
      G.take(dt); if (!G.scr) return;
      if (u >= A0 + T1 + T2 + T3) { G.scr = null; p.s = e + STAND; p.h = 0; p.on = true; p.coy = 0; p.vh = 0; p.v = 15; p.inv = Math.max(p.inv, 1.1); p.land = .16; p.sq = .4; p.yaw = 0; p.pit = 0; G.link(1); }
    },
    mat: m => {
      const r = pull(), o = smooth(0, 1, over()), c = smooth(0, A0, u), lean = .20 - .30 * r, sw = Math.sin(kick * 7.5) * .10 * (1 - r) * smooth(0, .12, kick);      // she swings a little while she hangs
      const f = up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(t, Math.sin(lean)).addScaledVector(l, sw).normalize(), n = t.clone().negate(); n.addScaledVector(f, -n.dot(f)).normalize(); const y = new V3().crossVectors(n, f);
      const B = new M4().makeBasis(f, y, n), w = wrist(m).applyMatrix4(B), P = E.clone().sub(w), q1 = new Qn().setFromRotationMatrix(B);
      const v = p.v, s = p.s; let P0 = P, q = q1;
      if (c < 1) { from ||= [new V3().setFromMatrixPosition(G.mum.g.matrix), new Qn().setFromRotationMatrix(G.mum.g.matrix)]; P0 = from[0].clone().lerp(P, c); q = from[1].clone().slerp(q1, c); }
      if (o > 0) { G.mat(m, e + STAND * lerp(.35, 1, o), x, 0, 0, 0, 0, 1, 0); const Z = new V3().setFromMatrixPosition(m.g.matrix), q2 = new Qn().setFromRotationMatrix(m.g.matrix), a = smooth(0, 1, o); P0 = new V3(lerp(P0.x, Z.x, a), lerp(P0.y, Z.y, a), lerp(P0.z, Z.z, 1 - (1 - a) * (1 - a)) + .18 * Math.sin(a * Math.PI)); q = q.clone().slerp(q2, a); }
      m.g.matrix.compose(P0, q, one); return P0.clone();
    } };
}
