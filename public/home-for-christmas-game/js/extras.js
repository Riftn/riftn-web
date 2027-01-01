// What no two runs share, and each thing only where it belongs: icicles under trees, ice that heaves up out of the lake, snow that comes off the bank and
// across the road, parcels out of the sleigh, balls of snow that roll down a branch she is climbing. Nothing ever rolls uphill. More of it every night.
import { THREE, V3, clamp, lerp, smooth, rng } from './gfx.js';
import * as W from './world.js';
export class Extras {
  constructor(G) {
    this.G = G; this.ob = []; this.pool = { ball: [], ice: [], box: [] }; this.next = 0; const g = rng(77);
    const s = new THREE.IcosahedronGeometry(1, 5), p = s.attributes.position, v = new V3(), k = [], K = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = 1 + .13 * W.vn(v.x * 1.7 + 4, v.y * 1.7 + v.z * 2.3) + .055 * W.vn(v.x * 4.1 + v.z * 3, v.y * 4.3 + 9) + .022 * W.vn(v.x * 11 + v.z * 7, v.y * 12 - v.z * 5); K.push(`${Math.round(v.x * 2e3)},${Math.round(v.y * 2e3)},${Math.round(v.z * 2e3)}`); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z); k.push(1); } s.deleteAttribute('uv'); s.computeVertexNormals(); { const n = s.attributes.normal, m = new Map(); K.forEach((q, i) => { let a = m.get(q); if (!a) m.set(q, a = new V3()); a.x += n.getX(i); a.y += n.getY(i); a.z += n.getZ(i); }); for (const a of m.values()) a.normalize(); K.forEach((q, i) => { const a = m.get(q); n.setXYZ(i, a.x, a.y, a.z); }); } s.setAttribute('k', new THREE.Float32BufferAttribute(k, 1)); const M = this.M = W.surf({ open: 1 }); M.keep = 1; delete M.defines.KEEP; M.needsUpdate = true;
    const mk = (geo, mat, n, a) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; G.gfx.scene.add(m); G.gfx.cast(m, W.SM); a.push(m); } }; mk(s, M, 5, this.pool.ball); mk(G.geo.spear, G.M.icicle, 6, this.pool.ice); this.pool.ice.forEach(m => { const d = m.md = new THREE.Mesh(G.geo.mound, G.M.snow2); d.visible = false; d.matrixAutoUpdate = false; d.frustumCulled = false; G.gfx.scene.add(d); });
    [[.50, .02, .02, .5], [.03, .27, .08, .5], [.06, .11, .42, .5]].forEach(c => { const b = new W.Build(), w = [.85, .82, .72, .7]; b.box([0, 0, 1], [1.15, 1.15, 1], c, .06, null, .10); b.box([0, 0, 1], [1.18, .2, 1.02], w, .06, null, .03); b.box([0, 0, 1], [.2, 1.18, 1.02], w, .06, null, .03); for (const e of [-1, 1]) b.ball([.34 * e, .2 * e, 2.2], [.42, .40, .24], w, .06, 10); mk(b.mesh(), G.M.ice, 2, this.pool.box); });
  }
  clear() { this.ob.forEach(o => { o.m.visible = false; if (o.m.md) o.m.md.visible = false; }); this.ob = []; this.next = 0; }
  get(k) { return this.pool[k].find(m => !m.visible); }
  // is there room there, and time to see it coming
  room(s, d) { const S = this.G.S; if (!S.clear(s) || !S.clear(s - 12) || S.busy?.(s) || s > S.end - 40 || (S.sky && s > S.sky - 60) || (S.leap && Math.abs(s - S.leap.s) < 60)) return false; for (let q = -14; q <= 10; q += 3) if (!S.solid(s + q, 0)) return false; return !S.ob.some(o => !o.gone && Math.abs(o.s - s) < d + o.d) && !this.ob.some(o => o.meet && Math.abs(o.meet - s) < d + 4); }
  step(dt) {
    const G = this.G, S = G.S, p = G.pl; if (G.mode !== 'play') { if (G.rest) this.clear(); } else if (!G.scr && !G.hunt.busy) this.plan();
    for (let i = this.ob.length - 1; i >= 0; i--) { const o = this.ob[i]; if (o.gone_ || !this[o.k](o, dt, G, S, p)) { o.m.visible = false; if (o.m.md) o.m.md.visible = false; this.ob.splice(i, 1); } }
  }
  plan() {
    const G = this.G, S = G.S, p = G.pl, n = G.night, hard = (n - 1) + G.level * .22; if (p.s < 60) { this.next = Math.max(this.next, 90 + 60 * Math.random()); return; } if (p.s < this.next) return;
    const gap = clamp(190 - 42 * hard, 54, 190) * (.7 + .6 * Math.random()), H = S.half(p.s), hz = S.haz || ['fall'], k = hz[Math.random() * hz.length | 0], near = () => clamp((Math.random() * 2 - 1) * H * .7 + p.x * .35, -H + .6, H - .6); let ok = 0;
    if (k === 'fall' || k === 'heave' || k === 'box') { const s = p.s + p.v * (k === 'box' ? 1.9 : 1.62); if (this.room(s, 8) && this[k === 'fall' ? 'drop' : k === 'heave' ? 'up' : 'parcel'](s, near())) { ok = 1; if (n > 1 && Math.random() < .5) this[k === 'fall' ? 'drop' : k === 'heave' ? 'up' : 'parcel'](s + 7, clamp(-p.x + (Math.random() - .5) * 2, -H + .6, H - .6)); } }
    else if (k === 'cross') { const T = 1.7, s = p.s + p.v * T; if (this.room(s, 9)) ok = this.cross(s, T, H); }
    else if (k === 'roll') { const vb = 15 + 2.2 * Math.min(5, hard), t = 100 / (p.v + vb), m = p.s + p.v * t; let up = 1; for (let q = 0; q <= 100; q += 10) if (S.track.t(clamp(p.s + q, 0, S.track.len)).z < .04) up = 0; if (up && this.room(m, 9)) ok = this.roll(p.s + 100, vb, m, H); }
    if (ok) { this.next = p.s + gap; return; }
    this.next = p.s + 9;
  }
  drop(s, x) { const m = this.get('ice'); if (!m) return 0; m.visible = true; this.G.sfx('crackhi', .45); this.ob.push({ k: 'fall', kind: 'spear', m, s, x, r: 1.0, d: 1.0, h1: 0, t: 0, meet: s }); return 1; }
  fall(o, dt, G, S, p) { o.t += dt; const u = o.t / 1.0; if (u < 1) { S.place(o.m, o.s, o.x, 26 * (1 - u * u), 0, 1); G.glow.add(S.at(o.s, o.x, .25), 1.3 + .5 * (1 - u), [.25, .5, .9].map(q => q * (.5 + u)), 1); o.h1 = u > .86 ? 2.6 : 0; } else if (!o.hit) { o.hit = 1; o.h1 = 2.4; S.plant(o.m, o.s, o.x); o.m.md.visible = true; S.place(o.m.md, o.s, o.x, -.03, o.s); G.puffs.burst(S.at(o.s, o.x, .2), 16, 5, .5, .8); G.puffs.burst(S.at(o.s, o.x, .5), 14, 8, .05, .7, 1); G.shake(.2, o.s); G.sfx('ice', .6); } return o.s > p.s - 12; }
  // the lake lets go: a blade of ice comes up from under her
  up(s, x) { const m = this.get('ice'); if (!m) return 0; m.visible = true; this.G.sfx('crackhi', .5, .8); this.G.sfx('groan', .3, 1.2); this.ob.push({ k: 'rise', kind: 'spear', m, s, x, r: 1.15, d: 1.0, h1: 0, t: 0, a: (Math.random() - .5) * .5, meet: s }); return 1; }
  rise(o, dt, G, S, p) {
    o.t += dt; const u = o.t / 1.0, h = u < 1 ? -5.2 : lerp(-5.2, -.6, 1 - Math.pow(1 - clamp((o.t - 1) / .16), 3)); o.m.matrix.copy(S.basis(o.s, o.x, o.a)).multiply(new THREE.Matrix4().makeRotationX(.16 * Math.sign(o.a || 1))).scale(new V3(1.15, 1.15, -1.0)).setPosition(S.at(o.s, o.x, h + 4.2)); o.m.matrixWorldNeedsUpdate = true;
    if (u < 1) { G.glow.add(S.at(o.s, o.x, .12), 1.2 + 1.1 * u, [.25, .5, .9].map(q => q * (.35 + .8 * u)), 1); if (Math.random() < dt * 26 * u) G.puffs.burst(S.at(o.s + Math.random() - .5, o.x + 1.4 * (Math.random() - .5), .1), 2, 3, .06, .6, 1); } else if (!o.hit) { o.hit = 1; o.h1 = 3.2; G.puffs.burst(S.at(o.s, o.x, .2), 14, 6, .5, .8); G.puffs.burst(S.at(o.s, o.x, .5), 22, 10, .06, .9, 1, [0, 0, 5]); G.shake(.22, o.s); G.sfx('ice', .7, .85); } return o.s > p.s - 12;
  }
  // a parcel that slid off the sleigh. it lands, bounces once and sits there
  parcel(s, x) { const f = this.pool.box.filter(m => !m.visible), m = f[Math.random() * f.length | 0]; if (!m) return 0; m.visible = true; this.G.sfx('bell', .35, 1.2); this.ob.push({ k: 'land', kind: 'stub', m, s, x, r: 1.55, d: 1.45, h1: 0, t: 0, a: Math.random() * 6, meet: s }); return 1; }
  land(o, dt, G, S, p) { o.t += dt; const T = 1.15, u = o.t / T, w = o.t - T; let h = u < 1 ? 44 * (1 - u * u) : w < .34 ? 9 * w * (1 - w / .34) : 0; const tilt = u < 1 ? .9 * (1 - u) : w < .34 ? .25 * Math.sin(w / .34 * 3.14) : 0; o.m.matrix.copy(S.basis(o.s, o.x, o.a + 2.2 * Math.min(u, 1))).multiply(new THREE.Matrix4().makeRotationX(tilt)).setPosition(S.at(o.s, o.x, h - .05)); o.m.matrixWorldNeedsUpdate = true; if (u < 1) G.glow.add(S.at(o.s, o.x, .15), 1.3 + .6 * u, [.95, .42, .12].map(q => q * (.25 + .5 * u)), 1); else if (!o.hit) { o.hit = 1; o.h1 = 2.2; G.puffs.burst(S.at(o.s, o.x, .2), 18, 6, .5, .8); G.shake(.14, o.s); G.sfx('land', .7); } return o.s > p.s - 12; }
  // a ball of snow lets go of the bank, runs down it and across in front of her
  cross(s, T, H) { const m = this.get('ball'); if (!m) return 0; const e = Math.random() < .5 ? 1 : -1, R = 1.35 + .35 * Math.random(); m.visible = true; this.G.sfx('groan', .3, 1.4); const x0 = e * 17, x1 = clamp(this.G.pl.x, -H + 1, H - 1); this.ob.push({ k: 'over', die: 'ball', kind: 'stub', m, s, x: x0, e, v: 0, vx: (x1 - x0) / T, r: R + .3, d: R + .25, h1: R * 1.75, R, a: 0, t: 0, q: 0, meet: s }); return 1; }
  over(o, dt, G, S, p) {
    o.t += dt; const u = clamp(o.t / .5); o.x += o.vx * dt * lerp(.55, 1.12, u); o.a -= o.vx * dt / o.R; const ax = Math.abs(o.x), bh = 3.4 * smooth(8.5, 17, ax); if (ax > 15 && o.x * o.e < 0) return false; const r = new THREE.Matrix4().makeRotationX(o.a);
    o.m.matrix.copy(S.basis(o.s)).multiply(r).scale(new V3(o.R, o.R, o.R)).setPosition(S.at(o.s, o.x, bh + o.R * .9)); o.m.matrixWorldNeedsUpdate = true; for (let j = 1; j < 5; j++) { const x = o.x + Math.sign(o.vx) * (1.5 + 2.6 * j); if (Math.abs(x) < S.half(o.s) + 1) G.glow.add(S.at(o.s, x, .15), 1.3, [.95, .38, .10].map(c => c * .34 * (1 - j / 6)), 0); }
    o.q += dt * 30; while (o.q > 1) { o.q--; G.puffs.burst(S.at(o.s + (Math.random() - .5) * o.R, o.x - Math.sign(o.vx) * .6, bh + .15), 1, 1.6, .6, .6, 0, [0, 0, 1.4], .5, .4); } return o.s > p.s - 14;
  }
  roll(s, v, meet, H) { const m = this.get('ball'); if (!m) return 0; const R = H > 4 ? 1.7 : 1.28; m.visible = true; const x = (Math.random() < .5 ? -1 : 1) * (H > 4 ? 3.2 * Math.random() : .55 + .75 * Math.random()); this.ob.push({ k: 'ball', die: 'ball', kind: 'stub', m, s, x, v, r: R + .35, d: R + .3, h1: R * 1.75, R, a: 0, h: 0, vh: 0, meet, q: 0 }); return 1; }
  ball(o, dt, G, S, p) {
    o.s -= o.v * dt; o.a += o.v * dt / o.R; const so = S.solid(o.s, o.x); if (!so && o.h <= 0) o.gone = 1; if (o.gone) { o.vh -= 30 * dt; o.h += o.vh * dt; o.r = 0; if (o.h < -20) return false; } o.x += .5 * Math.sin(G.t * 1.7 + o.R * 9) * dt;
    const w = S.at(o.s, o.x, o.h + o.R * .9), t = S.track.t(clamp(o.s, 0, S.track.len)), b = S.basis(o.s), r = new THREE.Matrix4().makeRotationY(-o.a); o.m.matrix.copy(b).multiply(r).scale(new V3(o.R, o.R, o.R)).setPosition(w); o.m.matrixWorldNeedsUpdate = true;
    if (!o.gone && o.s - p.s < 70) { o.q += dt * 26; while (o.q > 1) { o.q--; const e = Math.random() < .5 ? 1 : -1; G.puffs.burst(S.at(o.s + .6, o.x + e * o.R * .5, .15), 1, 1.4, .6, .6, 0, [t.x * -2, t.y * -2, 1.4], .5, .4); } }
    if (!o.roar && o.s - p.s < 46) { o.roar = 1; G.sfx('groan', .35, 1.5); } return o.s > p.s - 14; }
}
