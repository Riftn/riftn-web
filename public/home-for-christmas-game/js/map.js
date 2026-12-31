// The map. Every place has its own ground and its own path; here is how the end of one lies against the beginning of the next, so that the whole way home is one piece of land.
import { THREE, V3, U, clamp, lerp, smooth, damp } from './gfx.js';
import { mood } from './gifts.js';
import { JOIN } from './joins.js';
const SEE = 480, BACK = 320, TONE = ['uFogC', 'uFogM', 'uFogW', 'uFogWD', 'uMoonC', 'uMoonD', 'uFogD', 'uMoonS', 'uDeep', 'uAur', 'uAmbU', 'uAmbH'], DIR = { uFogWD: 1, uMoonD: 1 }, NO = new THREE.Vector4(0, 0, 0, 1), ID = new THREE.Matrix4();
const read = () => TONE.map(k => { const v = U[k].value; return v.clone ? v.clone() : v; }), write = a => TONE.forEach((k, i) => { if (U[k].value.copy) U[k].value.copy(a[i]); else U[k].value = a[i]; });
// the light of a place: fog, moon, and what sort of night it is
export function light(G, S) { U.uMoonD.value.set(...S.moon).normalize(); U.uMoonC.value.setRGB(.80, .90, 1.06).multiplyScalar(.53 * (S.moonK ?? 1)); U.uFogC.value.setRGB(S.fog[0] * .98, S.fog[1] * .86, S.fog[2] * .68); U.uFogD.value = S.fogD * .66; { const m = S.fogM || [.060, .108, .215]; U.uFogM.value.setRGB(m[0] * 1.15, m[1], m[2] * .78); } U.uFogW.value.setRGB(...(S.warm || [0, 0, 0])).multiplyScalar(1.7); U.uFogWD.value.set(...(S.warmD || [1, 0, 0])).normalize(); mood(G, S); U.uAur.value = Math.max(U.uAur.value, S.aur || 0); U.uMoonS.value = S.moonS || .062; U.uDeep.value = S.deep || 0; }
export class Land {
  constructor(G) { this.G = G; this.J = []; this.back = null; this.a = 0; this.last = null; }
  // lay every place against the one before it
  build() {
    const G = this.G; JOIN.forEach((o, i) => {
      const j = (i + 1) % G.stages.length, A = G.stages[i], B = G.stages[j]; o = { ...o, a: typeof o.a === 'function' ? o.a(A) : o.a }; const ta = o.exit?.t.clone() || A.track.t(o.a), tb = B.track.t(o.b), yaw = Math.atan2(ta.y, ta.x) - Math.atan2(tb.y, tb.x), pa = o.exit?.p.clone() || A.track.w(o.a, 0, 0), pb = B.track.w(o.b, 0, 0), dz = typeof o.dz === 'function' ? o.dz(A, B, pa, pb) : o.dz || 0;
      const N = new THREE.Matrix4().makeRotationZ(yaw), q = pb.clone().applyMatrix4(N); N.setPosition(pa.x - q.x, pa.y - q.y, pa.z + dz - q.z); const Ni = N.clone().invert(), na = new V3(ta.x, ta.y, 0).normalize(), nb = new V3(tb.x, tb.y, 0).normalize(), g = new THREE.Group(); g.visible = false; g.matrixAutoUpdate = false; G.gfx.scene.add(g);
      const J = this.J[i] = { ...o, i, j, A, B, N, Ni, yaw, g, cA: o.open ? NO : new THREE.Vector4(-na.x, -na.y, 0, na.dot(pa)), cB: o.open ? NO : new THREE.Vector4(nb.x, nb.y, 0, -nb.dot(pb)) }; o.make?.(J, G, m => { g.add(m); m.matrixAutoUpdate = false; m.updateMatrix(); return m; });
      // the same borders, seen from the other side
      const over = (c, M) => { const n = new V3(c.x, c.y, c.z), p = n.clone().multiplyScalar(-c.w).applyMatrix4(M); n.transformDirection(M); return new THREE.Vector4(n.x, n.y, n.z, -n.dot(p)); }; J.cAb = o.open ? NO : over(J.cA, Ni); J.cBa = o.open ? NO : over(J.cB, N);
    }); G.stages.forEach(S => { S.g.matrixAutoUpdate = false; }); this.tag(); this.show();
  }
  tag() {      // every mesh knows which place it belongs to
    const M = this; M.G.stages.forEach((S, i) => S.g.traverse(o => { o.userData.pl = i; })); M.G.gfx.scene.traverse(o => { if (!(o.isMesh || o.isInstancedMesh) || o.userData.tg) return; o.userData.tg = 1; const own = o.onBeforeRender; o.onBeforeRender = function (r, s, c, g, m, q) { own.call(this, r, s, c, g, m, q); M.set(o.userData.pl ?? -1, m); }; });
  }
  set(k, m) { if (this.last === k && this.lm === m) return; if (this.last !== k) { const c = this.cut?.[k]; U.uCut.value.copy(c ? c[0] : NO); U.uLoc.value.copy(c ? c[1] : ID); if (this.lm === m) m.uniformsNeedUpdate = true; this.last = k; } this.lm = m; }
  // which places can be seen from here, where each of them stands, and where it stops
  show() {
    const G = this.G, i = G.level, p = G.pl, S = G.stages[i], b = this.back, J = this.J[i], on = {}, cut = {}; if (b && (p.s > b.b + BACK || b.j !== i)) { this.back = null; return this.show(); }
    on[i] = ID; cut[i] = [b ? b.cB : J ? J.cA : NO, ID]; if (b) { on[b.i] = b.Ni; cut[b.i] = [b.cAb, b.N]; } if (J && !b && p.s > J.a - SEE) { on[J.j] = J.N; cut[J.j] = [J.cBa, J.Ni]; if (this.fresh !== J.j) { this.fresh = J.j; J.B.rearm(J.b); J.ready?.(J, G); this.tag(); } } else if (!b) this.fresh = null;
    this.cut = cut; const cast = [...G.gfx.base]; G.stages.forEach((q, k) => { const m = on[k]; q.g.visible = !!m; if (!m) { if (q.fd) q.fd.value = 0; if (q.fn) q.fn.value = 0; return; } if (!q.g.matrix.equals(m)) { q.g.matrix.copy(m); q.g.matrixWorldNeedsUpdate = true; } cast.push(...q.cast); }); this.J.forEach(j => { const m = j === b ? j.Ni : j === J ? ID : null; j.g.visible = !!m && (j === b || !!(J && on[J.j])); if (m && !j.g.matrix.equals(m)) { j.g.matrix.copy(m); j.g.matrixWorldNeedsUpdate = true; } }); G.gfx.casters = cast;
  }
  open() { this.back = null; this.fresh = null; this.tone = null; this.next = null; this.show(); const S = this.G.stages[this.G.level]; if (!S.air) { if (S.fd) S.fd.value = 1; if (S.fn) S.fn.value = 1; } }
  // the light changes with the ground she covers
  shine() {
    const G = this.G, s = G.pl.s, b = this.back, J = this.J[G.level]; let k = 1, q = null, yaw = 0; if (b) { k = .5 + .5 * smooth(b.b, b.b + 220, s); q = this.old; yaw = -b.yaw; } else if (J && s > J.a - 280) { if (!this.next) { this.tone ||= read(); const w = read(), n = G.night; if (!J.j) G.night++; light(G, J.B); G.night = n; this.next = read(); write(w); mood(G, G.S, 1); } k = 1 - .5 * smooth(J.a - 280, J.a, s); q = this.next; yaw = J.yaw; } if (!q || k >= 1 && !this.on) return; this.on = k < 1; const c = Math.cos(yaw), n = Math.sin(yaw); this.tone ||= read();
    TONE.forEach((h, i) => { const a = q[i], t = this.tone[i]; if (typeof t === 'number') { U[h].value = lerp(a, t, k); return; } const v = DIR[h] ? new V3(a.x * c - a.y * n, a.x * n + a.y * c, a.z) : a; U[h].value.copy(v).lerp(t, k); if (DIR[h]) U[h].value.normalize(); });
  }
  // over the border. nothing moves: only the numbers are counted from the new place now
  cross(P0, e0) {
    const G = this.G, J = this.J[G.level], p = G.pl, A = J.A, B = J.B, P = (P0 || A.at(p.s, p.x, p.h)).applyMatrix4(J.Ni), ea = e0 || A.track.t(p.s), tone = this.tone || read(); let s = P0 ? J.b : J.b + (p.s - J.a), d; if (!J.j) G.nightfall(); for (let k = 0; k < 12; k++) { d = P.clone().sub(B.track.w(s, 0, 0)); s += d.dot(B.track.t(s)); } d = P.clone().sub(B.track.w(s, 0, 0)); const x = d.dot(B.track.l(s)), eb = B.track.t(s), h = p.on ? 0 : d.dot(B.track.u(s)) - B.top(s, x), wd = Math.atan2(ea.y, ea.x) - J.yaw - Math.atan2(eb.y, eb.x);
    G.warp(J.j, J.Ni, { s, x, h, pit: Math.asin(ea.z) - Math.asin(eb.z), yaw: Math.atan2(Math.sin(wd), Math.cos(wd)) }); this.back = J; this.old = tone; this.tone = read(); this.next = null; this.on = 1; this.turn(-J.yaw); this.t = 0; this.show(); this.shine(); G.S.arrive?.();
  }
  // straight off something that is not on the path at all, and into the air of the next place
  launch() { const G = this.G, p = G.pl, m = G.mum.g.matrix.clone().premultiply(this.J[G.level].Ni); p.on = false; p.v = 40; G.scr = null; this.cross(G.mp.clone(), this.J[G.level].exit.t.clone()); G.S.fly(1); G.sprung = { t: 0, q: new THREE.Quaternion().setFromRotationMatrix(m), p: new V3().setFromMatrixPosition(m) }; }
  turn(a) { this.a += a; U.uSkyA.value.set(Math.cos(-this.a), Math.sin(-this.a)); }
  // she takes off from the edge of one place and comes down in the next
  sail() {
    const G = this.G, J = this.J[G.level], c = { a: G.cam.az || 0, d: 6.9, z: 3.9, y: .5, f: G.cam.f }, D = Math.max(24, J.a - G.pl.s + J.to - J.b), sd = J.side ?? 1; let p = G.pl, S = G.S, u = 0, d = 0, over = 0, z0 = S.at(p.s, p.x, p.h).z, z1 = J.B.at(J.to, 0, 0).applyMatrix4(J.N).z, fly = p.h > 3; const up = J.up ?? 7, v = J.v ?? 34;
    p.duck = p.skid = 0; p.on = false; p.air = fly ? 1 : 0; p.vh = 14; p.v0 = 14; p.dive = 0; p.soft = 0; if (!fly) { G.spray(26, 1.2); G.shake(.12); G.sfx('jump', 1); } G.sfx('riser', .5); G.sfx('glide', .9); G.vw = null;
    const scr = G.scr = { t: 0, own: 1, leap: 1, clip: () => [p.air < .26 ? 'air' : 'glide', p.air < .26 ? .1 + p.air : G.t * .8], step: dt => {
      const I = G.inp; p.air += dt; p.inv = 1; p.v = damp(p.v, v, 1.6, dt); p.s += p.v * dt; d += p.v * dt; u = clamp(d / D); const z = z0 + (z1 - z0) * Math.pow(u, J.e ?? 1.35) + up * 4 * u * (1 - u), H = Math.min(S.half(p.s), 6) - .1; let w = clamp(I.l - I.r + I.ax, -1, 1) * 9; if (I.abs !== null) w = clamp((I.abs - p.x) * 8, -11, 11); p.vx = damp(p.vx, w, 5, dt); p.x += p.vx * dt; if (Math.abs(p.x) > H) p.x = lerp(p.x, Math.sign(p.x) * H, 1 - Math.exp(-6 * dt)); const zz = S.track.w(p.s, p.x, S.top(p.s, p.x)).z, h0 = p.h; p.h = Math.max(over ? .02 : -99, (z - zz) / S.track.u(p.s).z); p.vh = clamp((p.h - h0) / Math.max(dt, 1e-4), -30, 14); p.glide = p.air > .26 ? 1 : 0;
      if (!over && p.s >= J.a) { over = 1; this.cross(); S = G.S; p = G.pl; G.scr = scr; scr.arr = 1; const k = J.Ni.elements[14]; z0 += k; z1 += k; G.check = J.to; } else if (over) G.take(dt);
      if (u >= 1) { G.scr = null; p.glide = 0; p.vh = -12; G.land(); p.skid = p.skT = .35; G.spray(24, 1.1); p.inv = 1.3; } },
      cam: dt => { const tall = G.tall, q = Math.sin(Math.PI * Math.min(1, u * 1.12)), a = G.spr(c, 'a', (J.az ?? .5) * sd * q, 2.4, dt), r = G.spr(c, 'd', (tall ? 7.8 : 6.9) + (J.far ?? 2.6) * q, 2.4, dt), h = G.spr(c, 'z', (tall ? 4.7 : 3.9) + (J.hi ?? .4) * q, 2.4, dt), f = G.spr(c, 'f', (tall ? 74 : 61) + 6 * q, 2.4, dt), y = G.spr(c, 'y', .5 - (J.dip ?? 1.6) * q, 2.4, dt), t = S.track.t(p.s), F = new V3(t.x, t.y, 0).normalize(), W = S.at(p.s, p.x, p.h); F.lerp(t, smooth(.55, 1, u)).normalize(); const L = new V3(-F.y, F.x, 0).normalize(), P = W.clone().addScaledVector(F, -r * Math.cos(a)).addScaledVector(L, r * Math.sin(a)); P.z += h; const T = W.clone().addScaledVector(F, 9).addScaledVector(L, -1.2 * Math.sin(a) * 2); T.z += y; const gz = S.at(Math.max(p.s - r, 0), 0, 0).z + 1.2; if (u > .6 && P.z < gz) P.z = gz; return [P, T, f, 12, -.05 * Math.sin(a)]; } };
  }
  // this place is done with: run on to its edge, and off it
  leave() { const G = this.G, J = this.J[G.level]; if (J && !J.run && !G.scr && G.pl.s >= (J.go ?? 0)) this.sail(); }
  step(dt = .016) { const G = this.G, J = this.J[G.level]; for (const q of G.stages) if (q.g.visible && !q.air) { if (q.fn) q.fn.value = Math.min(1, q.fn.value + dt / 1.8); if (q.fd) q.fd.value = clamp(q.fd.value + (q === G.stages[G.level] ? dt : -dt) / 1.8); } if (G.mode === 'play' && G.done && J) { if (J.run && !G.scr && G.pl.s >= J.a) this.cross(); else this.leave(); } this.show(); this.shine(); }
}
