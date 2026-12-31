// Where each place ends and the next begins. a: how far along the old path the border is; b: the same line on the new path; go: where she takes off; to: where she comes down; dz: how the new path lies above the old one there.
import { THREE, V3, clamp, lerp, smooth, rng } from './gfx.js';
import * as W from './world.js';
import { roadMat } from './level4.js';
// a sheet of snow: f(u, v) gives the point, nu by nv of them
const cloth = (f, nu, nv) => { const v = [], n = [], k = [], t = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = f(i / nu, j / nv); v.push(p.x, p.y, p.z); k.push(1); } const P = (i, j) => { const o = (clamp(i, 0, nu) * (nv + 1) + clamp(j, 0, nv)) * 3; return new V3(v[o], v[o + 1], v[o + 2]); }; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = P(i + 1, j).sub(P(i - 1, j)).cross(P(i, j + 1).sub(P(i, j - 1))).normalize(); if (q.z < 0) q.negate(); n.push(q.x, q.y, q.z); if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; t.push(a, c, b, b, c, d); } } return W.geomOf(new Float32Array(v), new Float32Array(n), new Float32Array(k), new Uint32Array(t)); };
export const JOIN = [
  // the same forest: one bough grows on into the next
  { a: 1090, b: 12, run: 1, dz: (A, B) => A.top(1090, 0) - B.top(12, 0) },
  // out over the water she has been following down, and on to the ice
  { a: A => A.end - 28, b: -30, to: 26, up: 1.5, v: 40, dz: (A, B, pa) => A.lakeZ - pa.z, az: .3 },
  // over the last of the ice and in at the gate, without a stop
  { a: 1062, b: 0, run: 1 },
  // out through the great window, with the mountain straight down in front of her
  { go: 1092, a: 1106, b: -34, to: 36, up: 5, dz: (A, B) => -7 - B.top(-34, 0), make(J, G, add) {      // the shoulder the palace stands on
      const { A, B, N } = J, T = A.track.t(J.a); T.z = 0; T.normalize(); const z0 = A.track.w(J.a, 0, 0).z;
      const M = new THREE.Mesh(cloth((u, v) => { const x = Math.sign(v - .5) * 330 * Math.pow(Math.abs(v * 2 - 1), 1.7), w = B.track.w(J.b, x, B.H(J.b, x)).applyMatrix4(N), q = 1 - u, ax = Math.abs(x), hi = lerp(z0 - 3.2, w.z + 26, smooth(16, 90, ax)), z = lerp(w.z, hi, smooth(0, 1, q)) + 1.4 * W.vn(x * .06, q * 3 + 5) * Math.sin(Math.PI * q); return new V3(w.x, w.y, 0).addScaledVector(T, -q * lerp(3.5, 34, smooth(52, 90, ax)) + .15).setZ(z); }, 16, 130), G.M.snow2 || G.M.snow); M.frustumCulled = false; add(M); } },
  // off the last cliff and down on to the road
  { go: 1090, a: 1104.6, b: -78, to: 40, up: 8, dz: -44 },
  // the road runs above the village: over the bank and on to the first roof
  { go: 1070, a: 1079, b: -62, to: 30, up: 8, dz: -9, make(J, G, add) {
      const { A } = J, tr = A.track, m = roadMat(), v = [], n = [], k = [], q = [], t = [], la = [], nx = 150, ns = 10;      // the road across
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= ns; j++) { const x = lerp(-320, 320, i / nx), s = lerp(1028, 1066, j / ns), p = tr.w(s, x, .10); v.push(p.x, p.y, p.z); n.push(0, 0, 1); k.push(s - 1046); q.push(x + 900); { const w = tr.t(s); la.push(w.x, w.y); } if (i < nx && j < ns) { const a = i * (ns + 1) + j, b = a + 1, c = a + ns + 1, d = c + 1; t.push(a, b, c, b, d, c); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 1)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 1)); g.setAttribute('lat', new THREE.Float32BufferAttribute(la, 2)); g.setIndex(t); m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; const r = new THREE.Mesh(g, m); r.frustumCulled = false; add(r);
      // the hillside below it, down to the village
      const e = tr.w(J.a, 0, 0), T = tr.t(J.a), L = tr.l(J.a), h = new THREE.Mesh(cloth((u, w) => { const x = Math.sign(w - .5) * 420 * Math.pow(Math.abs(w * 2 - 1), 1.5), d = u * 62 + 5 * W.vn(x * .03, 2) * u; return e.clone().addScaledVector(L, x).addScaledVector(T, d - .4).setZ(.5 - 90 * smooth(-.18, 1.08, u) + 90 * smooth(-.18, 1.08, 0) - 1.0 * u + 2.2 * W.vn(x * .05, u * 5) * Math.sin(Math.PI * u)); }, 26, 150), G.M.snow); h.frustumCulled = false; add(h);
      // a fence along the edge, open where she goes through
      const b = new W.Build(), wd = [.17, .11, .07, .12], sn = [.78, .86, .97, .15]; for (const sd of [-1, 1]) { let o = null; for (let x = 9; x < 190; x += 11) { const z = A.bank(sd * x, 1072), p = tr.w(1072, sd * x, z); b.cyl([p.x, p.y, p.z - 2], [p.x, p.y, p.z + 6.6], .55, .5, wd, 0, 9); b.ball([p.x, p.y, p.z + 6.8], [.85, .85, .5], sn, 0, 9); if (o) for (const hh of [2.8, 5.2]) { b.cyl([o.x, o.y, o.z + hh], [p.x, p.y, p.z + hh], .28, .28, wd, 0, 6); b.cyl([o.x, o.y, o.z + hh + .3], [p.x, p.y, p.z + hh + .3], .25, .25, sn, 0, 6); } o = p; } } add(new THREE.Mesh(b.mesh(), G.M.ice)); } },
  // from the last roof down into the garden, with the tree straight ahead
  { go: 1064, a: 1086, b: -30, to: 66, up: 7, dz: (A, B, pa) => -1.2 - pa.z },
  // off the star, and up. nothing is cut away here: the garden stays where it is, underneath
  { open: 1, a: A => A.track.len, b: 0, exit: { p: new V3(.9, 0, 139.7), t: new V3(1, 0, 0) } },
  // down through the hole in the clouds, and there is the wood again, darker than before
  { open: 1, a: A => A.end + 34, b: -36, to: 30, up: 2, v: 44, e: .9, dz: -5, az: .35 },
];
