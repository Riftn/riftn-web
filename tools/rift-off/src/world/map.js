import * as THREE from 'three';
import { chamferBox, polyPrism, tubeY, catenaryTube, newTrs, rockGeometry } from './util.js';
import { makeLeafBall, makeIvy, makeVine, makeFern, makeFlower, growTree, limb } from './flora.js';
import { HALF, WALK, growth, noise, setBlocked, STANDS } from './cover.js';

/**
 * WORLD: the map. A city block nobody has swept for a lifetime.
 *
 *              N  (the leaning tower stands in the haze up here)
 *    +---------+-----------+---------+
 *    |  HALL   |  street   |  HALL   |      four ruins and a two-level hall
 *    |     T2  |           |  T2     |      in every quarter, a square with a
 *    |  T1 +---+-----------+---+ T1  |      great tree in its old fountain, and
 *    +-----+      SQUARE       +-----+      a footbridge that rings the whole
 *    street        TREE        street       block at roof level
 *    +-----+                   +-----+
 *    |  T1 +---+-----------+---+ T1  |
 *    |     T2  |           |  T2     |
 *    |  HALL   |           |  HALL   |
 *    +---------+-----------+---------+
 *
 * Three ways through every fight: the street, the back lanes through the halls,
 * and the roofs. Tall grass (cover.js) grows along all of them. Units are
 * metres, +x east, +z south, y = 0 at street level.
 */
export { HALF, WALK };
export const DECK_Y = 4.5;

const Q = [
  // sx, sz, looks and storeys of the two ruins, what the hall used to be
  { sx: 1, sz: -1, k1: 'frame', k2: 'brick', n1: 6, n2: 8, hall: 'market' },
  { sx: -1, sz: -1, k1: 'brick', k2: 'frame', n1: 7, n2: 6, hall: 'library' },
  { sx: 1, sz: 1, k1: 'plaster', k2: 'frame', n1: 5, n2: 7, hall: 'garage' },
  { sx: -1, sz: 1, k1: 'frame', k2: 'plaster', n1: 8, n2: 5, hall: 'greenhouse' },
];

/** Footprints, also used by the minimap and the open-ground test. */
export const FOOTPRINTS = [];
for (const q of Q) {
  FOOTPRINTS.push({ id: `T1${q.sx}${q.sz}`, x: q.sx * 28, z: q.sz * 14.5, w: 14, d: 11, floors: 6 });
  FOOTPRINTS.push({ id: `T2${q.sx}${q.sz}`, x: q.sx * 14.5, z: q.sz * 29, w: 11, d: 14, floors: 8 });
  FOOTPRINTS.push({ id: `H${q.sx}${q.sz}`, x: q.sx * 31, z: q.sz * 31, w: 16, d: 12, floors: 1, enterable: true, hall: true });
}

export const SPAWNS = [
  [0, 41, 0, 'south street'],
  [0, -41, Math.PI, 'north street'],
  [41, 5, Math.PI / 2, 'east street'],
  [-41, -5, -Math.PI / 2, 'west street'],
  [31, -30, Math.PI, 'market'],
  [-31, 30, 0, 'greenhouse'],
  [31, 31, 0, 'garage'],
  [-31, -31, Math.PI, 'library'],
  [43.6, -43, Math.PI * 0.75, 'north east corner'],
  [-43.6, 43, -Math.PI * 0.25, 'south west corner'],
  [22, 6, Math.PI / 2, 'square east'],
  [-22, -6, -Math.PI / 2, 'square west'],
];

/** Where bandages and ammunition lie. */
export const PICKUPS = [
  [0, 9.5, 'health'],
  [0, -9.5, 'ammo'],
  [31, -34, 'ammo'],
  [-31, 34, 'health'],
  [33, 28.5, 'health'],
  [-33, -28.5, 'ammo'],
];

/** The old fountain with the great tree in it. */
const BASIN = 7.0;

setBlocked((x, z) => {
  for (const f of FOOTPRINTS) {
    const m = f.hall ? 0.1 : 0.0;
    if (Math.abs(x - f.x) < f.w / 2 + m && Math.abs(z - f.z) < f.d / 2 + m) return true;
  }
  if (Math.hypot(x, z) < BASIN + 0.7) return true;
  return false;
});

const FLOOR = 3.3;

export class MapBuilder {
  constructor(A, rng, { density = 1, rich = true } = {}) {
    this.A = A;
    this.rng = rng;
    this.density = density;
    /** Leaves with six corners instead of four, two kinds of each, hanging things that cast a shadow. */
    this.rich = rich;
    this.lights = [];
  }

  // ----------------------------------------------------------- small tools --
  /** A chamfered box that stands on `y`. */
  b(key, x, y, z, sx, sy, sz, o = {}) {
    const bevel = o.bevel ?? Math.min(0.05, Math.min(sx, sy, sz) * 0.12);
    const k = `b${sx.toFixed(2)},${sy.toFixed(2)},${sz.toFixed(2)},${bevel.toFixed(3)}`;
    const g = this.A.cache(k, () => chamferBox(sx, sy, sz, bevel));
    this.A.add(key, g, newTrs(x, y + sy / 2, z, o.ry ?? 0, 1, 1, 1, o.rx ?? 0, o.rz ?? 0), { masks: o.masks ?? [0.35, 0.45, 0] });
    if (o.solid) this.A.box(o.solid === true ? this.A.surfaceOf(key) : o.solid, x, y + sy / 2, z, sx, sy, sz, o.ry ?? 0);
    return this;
  }

  /** A plain box, twelve triangles: for the many parts nobody stands next to. */
  q(key, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0, masks = [0.3, 0.5, 0]) {
    const g = this.A.cache('unit', () => new THREE.BoxGeometry(1, 1, 1));
    this.A.add(key, g, newTrs(x, y + sy / 2, z, ry, sx, sy, sz, rx, rz), { masks });
    return this;
  }

  groundY(x, z) {
    return groundY(x, z);
  }

  light(color, x, y, z, intensity, range, priority = 2) {
    const l = new THREE.PointLight(new THREE.Color(...color), intensity, range, 2);
    l.position.set(x, y, z);
    l.castShadow = false;
    this.lights.push({ light: l, range, priority });
    return l;
  }

  poster(i, x, y, z, w, h, ry) {
    const g = new THREE.PlaneGeometry(w, h);
    const a = g.getAttribute('uv');
    for (let k = 0; k < 4; k++) a.setXY(k, ((i % 4) + a.getX(k)) / 4, (1 - Math.floor(i / 4) + a.getY(k)) / 2);
    this.A.addOnce('poster', g, newTrs(x, y, z, ry));
  }

  // -------------------------------------------------------------- greenery --
  sow() {
    const { A, rng } = this;
    const lo = this.density < 0.5;
    const round = this.rich;
    for (let i = 0; i < 3; i++) {
      // Every shape costs a draw per block of the map, so only a fast machine
      // gets two of each. Turned and scaled, one is hard to tell from two.
      if (i >= (round ? 2 : 1)) {
        A.same(`leaf${i}`, 'leaf0');
        A.same(`ivy${i}`, 'ivy0');
        continue;
      }
      A.proto(`leaf${i}`, { geo: makeLeafBall(rng, { leaves: lo ? 30 : 64, size: lo ? 0.24 : 0.17, round }), far: makeLeafBall(rng, { leaves: lo ? 18 : 28, size: lo ? 0.32 : 0.26, round: false }), key: 'leaf' });
      A.proto(`ivy${i}`, { geo: makeIvy(rng, { leaves: lo ? 40 : 86, size: lo ? 0.22 : 0.155, round }), far: makeIvy(rng, { leaves: lo ? 20 : 34, size: lo ? 0.31 : 0.245, round: false }), key: 'ivy', castShadow: false });
    }
    A.proto('vine0', { geo: makeVine(rng, { leaves: lo ? 14 : 26, size: lo ? 0.17 : 0.12, round }), far: makeVine(rng, { leaves: lo ? 9 : 12, size: lo ? 0.21 : 0.18, round: false }), key: 'vine', castShadow: this.rich, maxDist: 60 });
    A.same('vine1', 'vine0');
    A.proto('fern', { geo: makeFern(rng, { fronds: lo ? 7 : 9, pairs: lo ? 6 : 9 }), key: 'fern', castShadow: false, maxDist: 42 });
    A.proto('flower', { geo: makeFlower(rng), key: 'flower', castShadow: false, maxDist: 34 });
    for (let i = 0; i < 3; i++) {
      if (lo && i) A.same(`rock${i}`, 'rock0');
      else A.proto(`rock${i}`, { geo: rockGeometry(rng, 0.5, 1, 0.62), key: 'concrete' });
    }
  }

  /** Ivy over part of a wall. (x,z) is its middle at the foot, it faces `ry`. */
  ivy(x, y, z, w, h, ry, amount = 0.6, s = 1) {
    const { A, rng } = this;
    const cx = Math.cos(ry);
    const cz = -Math.sin(ry);
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    s *= 0.78;
    const stepU = 1.0 * s;
    const sd = rng.float() * 90;
    for (let u = -w / 2; u <= w / 2; u += stepU) {
      for (let v = 0.3; v <= h; v += stepU) {
        const f = noise(u * 0.32 + sd, v * 0.2 + sd * 0.7) * 0.75 + noise(u * 0.9 + sd, v * 0.8) * 0.25;
        if (f > amount * (1.12 - (v / h) * 0.55)) continue;
        const uu = u + rng.range(-0.35, 0.35) * s;
        const c = rng.range(0.5, 1.15);
        A.put(`ivy${Math.floor(rng.float() * 3)}`, x + cx * uu + nx * 0.03, y + v + rng.range(-0.3, 0.3), z + cz * uu + nz * 0.03, ry, s * rng.range(0.75, 1.2), [c * rng.range(0.85, 1.3), c, c * 0.9]);
      }
    }
  }

  /** Strands hanging from an edge that runs along `ry`'s sideways axis. */
  vines(x, y, z, w, ry, n, drop = 2) {
    const { A, rng } = this;
    for (let i = 0; i < n; i++) {
      const u = rng.range(-w / 2, w / 2);
      const s = rng.range(0.8, 1.5);
      const c = rng.range(0.8, 1.4);
      A.putS(`vine${i % 2}`, x + Math.cos(ry) * u, y, z - Math.sin(ry) * u, rng.float() * 6.28, s, drop * rng.range(0.35, 1.15), s, [c, c, c * 0.8]);
    }
  }

  /** A heap of leaves: bushes, crowns that fell, growth on a car roof. */
  bush(x, y, z, r, n = 3, tint = 1) {
    for (let i = 0; i < n; i++) {
      const s = r * this.rng.range(0.7, 1.2);
      const c = tint * this.rng.range(0.8, 1.2);
      this.A.put(`leaf${i % 3}`, x + this.rng.range(-0.6, 0.6) * r, y + s * 0.42, z + this.rng.range(-0.6, 0.6) * r, this.rng.float() * 6.28, s, [c, c, c * 0.85]);
    }
  }

  tree(x, z, o = {}) {
    const y = o.y ?? this.groundY(x, z);
    growTree(this.A, this.rng, x, y, z, { dense: this.density < 0.5 ? 0.75 : 1, ...o });
    const r = (o.r ?? 0.22) * 1.25;
    if (o.solid !== false) this.A.box('wood', x, y + 1.6, z, r * 1.7, 3.2, r * 1.7);
  }

  /** Broken masonry in a heap. */
  heap(x, y, z, r, n, flat = 0.5) {
    const { A, rng } = this;
    for (let i = 0; i < n; i++) {
      const a = rng.float() * 6.28;
      const d = Math.sqrt(rng.float()) * r;
      const s = rng.range(0.25, 0.9) * (1.15 - (d / r) * 0.6);
      const yy = y + (1 - d / r) * r * flat * rng.range(0.2, 0.9);
      if (rng.float() < 0.7) A.put(`rock${i % 3}`, x + Math.cos(a) * d, yy, z + Math.sin(a) * d, rng.float() * 6.28, s * 1.5, [0.4, 0.6, 0.2], rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
      else this.q(rng.float() < 0.5 ? 'concrete' : 'brick', x + Math.cos(a) * d, yy, z + Math.sin(a) * d, s * 1.5, s * 0.35, s, rng.float() * 6.28, rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
    }
  }

  // ----------------------------------------------------------------- build --
  build() {
    this.sow();
    this.ground();
    this.fountain();
    for (const q of Q) {
      this.tower(q, 0);
      this.tower(q, 1);
      this.hall(q);
      this.lane(q);
    }
    this.walkway();
    this.square();
    this.streets();
    this.edge();
    this.railway();
    this.cables();
    this.undergrowth();
  }

  ground() {
    const A = this.A;
    const S = HALF + 20;
    const g = new THREE.PlaneGeometry(S * 2, S * 2, 44, 44);
    g.rotateX(-Math.PI / 2);
    A.add('road', g, null, {
      paint: (x, y, z, nx, ny, nz, o) => {
        o[1] = 0.25 + 0.3 * Math.abs(Math.sin(x * 0.7) * Math.cos(z * 0.9));
      },
    });
    g.dispose();
    A.box('concrete', 0, -0.5, 0, S * 2, 1, S * 2);

    // Pavements round every block. Roots have had their way with the slabs.
    const pave = (x0, z0, x1, z1) => {
      const w = Math.abs(x1 - x0);
      const d = Math.abs(z1 - z0);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const nx = Math.max(1, Math.round(w / 2.4));
      const nz = Math.max(1, Math.round(d / 2.4));
      const t = 0.012;
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < nz; j++) {
          this.b('slab', cx - w / 2 + (w / nx) * (i + 0.5), this.rng.range(-0.03, 0.006), cz - d / 2 + (d / nz) * (j + 0.5), w / nx - 0.02, WALK, d / nz - 0.02, {
            bevel: 0.018,
            rx: this.rng.range(-t, t),
            rz: this.rng.range(-t, t),
            masks: [0.3, 0.2 + this.rng.float() * 0.6, 0],
          });
        }
      }
      A.box('concrete', cx, WALK / 2, cz, w, WALK, d);
    };
    for (const { sx, sz } of Q) {
      pave(sx * 21, sz * 6.4, sx * HALF, sz * 9.2);
      pave(sx * 6.4, sz * 21.8, sx * 9.2, sz * HALF);
      pave(sx * 9.2, sz * 9.2, sx * 21, sz * 21.8);
      pave(sx * 9.2, sz * 20, sx * 39.4, sz * 25);
      pave(sx * 20, sz * 25, sx * 23, sz * 37);
      pave(sx * 39.4, sz * 9.2, sx * HALF, sz * HALF);
      pave(sx * 9.2, sz * 36, sx * 39.4, sz * HALF);
    }
    // What is left of the painted lanes.
    for (let z = -44; z <= 44; z += 4) {
      if (Math.abs(z) < 12) continue;
      if (this.rng.float() < 0.7) this.b('concrete_pale', 0, -0.018, z, 0.16, 0.022, 1.9, { bevel: 0.002, masks: [0.9, 0.6, 0] });
      if (this.rng.float() < 0.7) this.b('concrete_pale', z, -0.018, 0, 1.9, 0.022, 0.16, { bevel: 0.002, masks: [0.9, 0.6, 0] });
    }
  }

  // ------------------------------------------------------------ the fountain --
  fountain() {
    const { A, rng } = this;
    const oct = (r) => Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      return [Math.cos(a) * r, -Math.sin(a) * r];
    });
    A.addOnce('concrete', polyPrism(oct(7.4), 0.42, { bevel: 0.05 }), newTrs(0, 0, 0.0), { masks: [0.4, 0.6, 0] });
    A.addOnce('concrete_pale', polyPrism(oct(7.0), 0.56, { bevel: 0.08 }), newTrs(0, 0.42, 0), { masks: [0.4, 0.5, 0] });
    A.addOnce('earth', polyPrism(oct(6.4), 0.05), newTrs(0, 0.97, 0), { masks: [0, 0.3, 0] });
    const solid = polyPrism(oct(7.0), 1.0);
    A.collideGeo('dirt', solid);
    solid.dispose();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const m = newTrs(Math.sin(a) * 7.95, 0, Math.cos(a) * 7.95, a);
      const ramp = polyPrism([[-1.75, 0], [1.75, 0], [1.75, 1.02]], 4.2, { bevel: 0.02 });
      ramp.rotateX(Math.PI / 2);
      ramp.rotateY(Math.PI / 2);
      ramp.computeBoundingBox();
      const c = ramp.boundingBox.getCenter(new THREE.Vector3());
      ramp.translate(-c.x, -ramp.boundingBox.min.y, -c.z);
      const p = ramp.getAttribute('position');
      let hi = 0;
      for (let k = 0; k < p.count; k++) if (p.getY(k) > 0.9) hi = p.getZ(k);
      if (hi > 0) ramp.rotateY(Math.PI);
      A.add('earth', ramp, m, { masks: [0.2, 0.4, 0] });
      A.collideGeo('dirt', ramp, m);
      ramp.dispose();
      this.heap(Math.sin(a) * 8.6 + Math.cos(a) * 2.4, 0, Math.cos(a) * 8.6 - Math.sin(a) * 2.4, 0.8, 5, 0.3);
    }

    // The great tree: a braided trunk, roots over the rim, a crown over it all.
    const top = 6.2;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.283;
      const pts = [];
      for (let i = 0; i <= 9; i++) {
        const t = i / 9;
        const tw = a + t * 1.5;
        const rr = 1.05 * (1 - 0.35 * t) + 0.9 * Math.pow(1 - t, 5);
        pts.push([Math.cos(tw) * rr, 0.5 + t * top, Math.sin(tw) * rr, 0.72 * (1 - 0.35 * t)]);
      }
      A.addOnce('bark', limb(pts, 9));
    }
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * 6.283 + rng.range(-0.2, 0.2);
      const L = rng.range(3.6, 7.6);
      const pts = [];
      let w = a;
      for (let i = 0; i <= 7; i++) {
        const t = i / 7;
        const d = 1.1 + t * L;
        w += rng.range(-0.1, 0.1);
        const y = d > 6.9 ? Math.max(0.05, 1.0 - (d - 6.9) * 0.95) : 1.0 + 0.75 * Math.pow(1 - t, 3);
        pts.push([Math.cos(w) * d, y, Math.sin(w) * d, 0.36 * (1 - 0.8 * t) + 0.03]);
      }
      A.addOnce('bark', limb(pts, 6));
    }
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 6.283 + rng.range(-0.25, 0.25);
      const pts = [];
      const L = rng.range(5.5, 8.5);
      const up = rng.range(3.4, 6.5);
      let w = a;
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        w += rng.range(-0.09, 0.09);
        const d = 0.4 + t * L;
        pts.push([Math.cos(w) * d, top + 0.1 + up * (1 - Math.pow(1 - t, 1.7)), Math.sin(w) * d, 0.42 * (1 - 0.82 * t)]);
        if (i > 1) {
          const n = 2 + Math.floor(t * 4);
          for (let q = 0; q < n * (this.density < 0.5 ? 0.6 : 1); q++) {
            const s = rng.range(1.5, 2.5);
            const c = rng.range(0.85, 1.35);
            const pt = pts[i];
            A.put(`leaf${q % 3}`, pt[0] + rng.range(-1.8, 1.8), pt[1] + rng.range(-0.4, 1.7), pt[2] + rng.range(-1.8, 1.8), rng.float() * 6.28, s, [c * 1.15, c, c * 0.85]);
          }
        }
      }
      A.addOnce('bark', limb(pts, 6));
      const e = pts[5];
      this.vines(e[0], e[1], e[2], 2.2, w, 5, 3.4);
    }
    A.box('wood', 0, 4, 0, 2.6, 7, 2.6);
    A.box('wood', 0, 4, 0, 2.6, 7, 2.6, Math.PI / 4);
    for (let k = 0; k < 26; k++) {
      const a = rng.float() * 6.28;
      const d = rng.range(2.2, 6.2);
      A.put('fern', Math.cos(a) * d, 1.0, Math.sin(a) * d, rng.float() * 6.28, rng.range(0.7, 1.4), [1, 1, 1]);
    }
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * 6.283;
      if (k % 2) this.bush(Math.cos(a) * 5.8, 1, Math.sin(a) * 5.8, 0.5, 2);
      this.vines(Math.cos(a) * 7.05, 1.02, Math.sin(a) * 7.05, 3, -a + Math.PI / 2, 6, 0.8);
    }
  }

  // ------------------------------------------------------------------ ruins --
  /**
   * A broken building: slabs, columns, wall panels and holes. `sides` lists the
   * faces worth building ([nx, nz]); the rest is a plain wall. One corner of
   * the top has come down.
   */
  ruin(x, z, w, d, n, kind, { sides = [[0, 1], [0, -1], [1, 0], [-1, 0]], base = 0, ivy = 0.55, ruinTo = 2.6, crisp = true, corner = null } = {}) {
    const { rng } = this;
    const key = { frame: 'concrete', brick: 'brick', plaster: rng.float() < 0.5 ? 'plaster' : 'plaster_blue' }[kind];
    const col = kind === 'frame' ? 0.46 : 1.25;
    const put = crisp ? this.b.bind(this) : (k, ax, ay, az, sx, sy, sz, o = {}) => this.q(k, ax, ay, az, sx, sy, sz, o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, o.masks);
    const [cx, cz] = corner ?? [rng.float() < 0.5 ? -1 : 1, rng.float() < 0.5 ? -1 : 1];
    // How many storeys still stand at a point of the plan.
    const seed = rng.float() * 50;
    const topAt = (px, pz) => {
      const u = ((px - x) / w) * cx + ((pz - z) / d) * cz; // -1..1, 1 at the broken corner
      return Math.max(1, Math.round(n - Math.max(0, u + 0.15) * ruinTo * 1.7 - noise(px * 0.4 + seed, pz * 0.4) * 1.3 + 0.4));
    };
    const inset = Math.min(1.7, Math.min(w, d) * 0.2);
    // Slabs, cut back towards the broken corner.
    for (let i = 1; i <= n; i++) {
      const y = base + i * FLOOR - 0.28;
      const cut = Math.max(0, i - (n - ruinTo)) / ruinTo;
      if (cut <= 0.01) put('concrete', x, y, z, w, 0.28, d, { masks: [0.5, 0.6, 0] });
      else {
        const lw = w * (1 - cut * 0.72);
        const ld = d * (1 - cut * 0.6);
        put('concrete', x - (cx * (w - lw)) / 2, y, z, lw, 0.28, d, { masks: [0.6, 0.6, 0] });
        if (cut < 0.9) put('concrete', x + (cx * lw) / 2, y + 0.002, z - (cz * (d - ld)) / 2, w - lw, 0.276, ld, { masks: [0.6, 0.6, 0] });
        // bent reinforcing bars along the break
        if (crisp) for (let k = 0; k < 6; k++) {
          const t = rng.range(-0.45, 0.45) * d;
          this.q('rust', x - (cx * (w - lw * 2)) / 2 + cx * 0.25, y + 0.12, z + t, rng.range(0.4, 1.1), 0.022, 0.022, rng.range(-0.4, 0.4), 0, rng.range(-0.5, 0.5));
        }
      }
    }
    // The dark core, one storey shorter than what is left at its corners.
    const core = Math.max(1, Math.min(n - 1, n - Math.ceil(ruinTo)));
    this.q('inside', x, base, z, w - inset * 2, core * FLOOR, d - inset * 2);
    if (n - 1 > core) this.q('inside', x - cx * w * 0.2, base + core * FLOOR, z - cz * d * 0.12, w * 0.42, (n - 1 - core) * FLOOR, d * 0.5);

    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const len = nx ? d : w;
      const off = (nx ? w : d) / 2;
      const ry = Math.atan2(nx, nz);
      const built = sides.some(([a, b]) => a === nx && b === nz);
      if (!built) {
        this.q(key, x + nx * (off - 0.15), base, z + nz * (off - 0.15), nx ? 0.3 : w, core * FLOOR, nx ? d : 0.3);
        continue;
      }
      const bays = Math.max(2, Math.round(len / (kind === 'frame' ? 3.5 : 2.9)));
      const bw = len / bays;
      const at = (t, o) => [x + nz * t + nx * (off + o), z - nx * t + nz * (off + o)];
      for (let i = 0; i <= bays; i++) {
        const t = -len / 2 + Math.min(len - col / 2, Math.max(col / 2, i * bw));
        const [px, pz] = at(t, -0.2);
        const h = topAt(px, pz);
        put(key, px, base, pz, col, h * FLOOR - (h === n ? 0.3 : rng.range(0.2, 1.8)), 0.4, { ry, masks: [0.4, 0.5, 0] });
      }
      for (let i = 0; i < bays; i++) {
        const t = -len / 2 + (i + 0.5) * bw;
        const [mx, mz] = at(t, 0);
        const tops = topAt(mx, mz);
        const iw = bw - col;
        for (let f = base ? 0 : 1; f < tops; f++) {
          const y = base + f * FLOOR;
          const last = f === tops - 1 && tops < n;
          const roll = rng.float();
          if (last && roll < 0.55) continue;
          // the wall under the window
          if (roll < 0.86) {
            const [px, pz] = at(t, -0.17);
            put(key, px, y, pz, iw + 0.04, kind === 'frame' ? 0.92 : 0.8, 0.24, { ry, masks: [0.4, 0.55, 0] });
            if (crisp) this.b('concrete_pale', ...swap(at(t, -0.1), y + (kind === 'frame' ? 0.92 : 0.8)), iw + 0.1, 0.07, 0.36, { ry, bevel: 0.015 });
          } else if (roll < 0.95 && crisp) {
            const [px, pz] = at(t, 0.05);
            put(key, px, y - 0.5, pz, iw * 0.9, 0.9, 0.2, { ry, rz: rng.range(-0.3, 0.3), rx: 0.12 });
          }
          if (kind !== 'frame' && !last) put(key, ...swap(at(t, -0.17), y + FLOOR - 0.75), iw + 0.04, 0.5, 0.26, { ry });
          if (!crisp) continue;
          // what is left of the window
          const wy = y + 0.98;
          const wh = FLOOR - 1.3 - (kind === 'frame' ? 0 : 0.4);
          const r2 = rng.float();
          if (r2 < 0.55) for (const m of iw > 2 ? [-0.25, 0.25] : [0]) if (rng.float() < 0.8) this.q('rust', ...swap(at(t + m * iw * 1.2, -0.22), wy), 0.05, wh, 0.05, ry, 0, rng.float() < 0.2 ? 0.12 : 0);
          if (r2 > 0.4 && r2 < 0.62) this.q('glass_old', ...swap(at(t - iw * 0.3, -0.23), wy), iw * 0.34, wh * rng.range(0.35, 1), 0.012, ry);
          if (r2 > 0.9) this.q('cloth', ...swap(at(t + iw * 0.2, -0.3), wy + 0.2), iw * 0.42, wh - 0.1, 0.03, ry, 0.06, 0);
          if (r2 > 0.62 && r2 < 0.7) this.q('wood', ...swap(at(t, -0.12), wy + 0.4), iw, 0.2, 0.04, ry, 0, rng.range(-0.25, 0.25));
        }
      }
      // Ivy climbs from the ground and pours over the slabs.
      const [ix, iz] = at(0, 0.02);
      const hh = Math.min(n, 1 + topAt(ix, iz)) * FLOOR;
      this.ivy(ix, base, iz, len - 0.4, hh * 0.92, ry, ivy * rng.range(0.7, 1.2), crisp ? 1.05 : 1.8);
      if (crisp) for (let f = 1; f < topAt(ix, iz); f++) {
        const [vx, vz] = at(rng.range(-0.3, 0.3) * len, 0.05);
        this.vines(vx, base + f * FLOOR, vz, len * 0.5, ry, Math.round(len * 0.5 * this.density + 1), 2.3);
      }
    }
    return { topAt, key };
  }

  tower(q, k) {
    const { A, rng } = this;
    const f = FOOTPRINTS[Q.indexOf(q) * 3 + k];
    const { x, z, w, d } = f;
    const n = k ? q.n2 : q.n1;
    A.box('concrete', x, (n * FLOOR) / 2, z, w, n * FLOOR, d);
    this.ruin(x, z, w, d, n, k ? q.k2 : q.k1, { corner: [-q.sx, -q.sz], ruinTo: 1.8 + rng.float() * 1.6 });

    // Street level: shutters, boards, bricked up doors, and one spill of rubble.
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const len = nx ? d : w;
      const off = (nx ? w : d) / 2;
      const ry = Math.atan2(nx, nz);
      const bays = Math.round(len / 3.5);
      const bw = len / bays;
      for (let i = 0; i < bays; i++) {
        const t = -len / 2 + (i + 0.5) * bw;
        const at = (o, u = 0) => [x + nz * (t + u) + nx * (off + o), z - nx * (t + u) + nz * (off + o)];
        const iw = bw - 0.5;
        const roll = rng.float();
        this.b('concrete_dark', ...swap(at(-0.2), 2.62), iw, 0.42, 0.3, { ry });
        if (roll < 0.3) {
          this.b('corrugated', ...swap(at(-0.26), 0.05), iw, 2.6, 0.1, { ry, bevel: 0.01, masks: [0.6, 0.8, 0], rz: rng.range(-0.015, 0.015) });
        } else if (roll < 0.5) {
          this.b('brick', ...swap(at(-0.3), 0), iw, 2.65, 0.2, { ry, bevel: 0.01 });
          if (rng.float() < 0.6) this.poster(Math.floor(rng.float() * 8), ...swap(at(-0.19), 1.5), 1.25, 1.25, ry);
        } else if (roll < 0.75) {
          this.q('hollow', ...swap(at(-0.55), 0), iw, 2.7, 0.1, ry);
          for (let p = 0; p < 4; p++) this.b('wood', ...swap(at(-0.2, rng.range(-0.1, 0.1)), 0.35 + p * 0.55), iw + 0.2, 0.26, 0.05, { ry, bevel: 0.008, rz: rng.range(-0.13, 0.13) });
        } else {
          this.q('hollow', ...swap(at(-0.6), 0), iw, 2.7, 0.1, ry);
          this.b('rust', ...swap(at(-0.35), 0), 0.07, 2.6, 0.07, { ry });
          this.q('glass_old', ...swap(at(-0.35, iw * 0.25), 0.1), iw * 0.4, rng.range(0.6, 2.3), 0.014, ry);
          const [hx, hz] = at(0.1);
          this.heap(hx, 0.05, hz, 0.75, 6, 0.6);
        }
      }
      // An awning's bones, or a sign that lost its shop.
      if (rng.float() < 0.55) {
        const u = rng.range(-0.25, 0.25) * len;
        const px = x + nz * u + nx * (off + 0.1);
        const pz = z - nx * u + nz * (off + 0.1);
        this.b('steel_old', px, 2.95, pz, 3.2, 0.75, 0.14, { ry, rz: rng.range(-0.08, 0.08) });
        this.poster(Math.floor(rng.float() * 8), px + nx * 0.08, 3.32, pz + nz * 0.08, 2.4, 0.62, ry);
        this.vines(px, 3.0, pz, 3, ry, 4, 1.2);
      }
    }
    // Roof: a tank, and trees that have found enough dust to live on.
    const top = n * FLOOR;
    const rx = x + q.sx * w * 0.25;
    const rz = z + q.sz * d * 0.25;
    if (k) {
      A.addOnce('rust', tubeY(1.0, 1.9, { radial: 14 }), newTrs(rx, top + 1.0, rz), { masks: [0.4, 0.6, 0] });
      for (const [a, b] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) this.b('rust', rx + a, top, rz + b, 0.1, 1.1, 0.1);
    } else this.tree(rx, rz, { y: top - 0.1, h: 4.6, r: 0.13, solid: false });
    this.bush(x + q.sx * w * 0.38, top - 0.1, z - q.sz * d * 0.1, 0.9, 3);
    this.vines(x + q.sx * (w / 2), top, z, d * 0.7, Math.PI / 2, 8, 4);
  }

  // ------------------------------------------------------------------ halls --
  /** One storey you can fight through, with a roof you can fight on. */
  hall(q) {
    const { A, rng } = this;
    const f = FOOTPRINTS[Q.indexOf(q) * 3 + 2];
    const { x, z, w, d } = f;
    const { sx, sz } = q;
    const H = DECK_Y - 0.3;
    const T = 0.4;
    const key = { market: 'brick', library: 'plaster', garage: 'concrete', greenhouse: 'plaster_blue' }[q.hall];
    // Walls, listed as solid runs so every opening is a real gap. Openings:
    // two on the lane (3 m), one on each short side, one wide on the back.
    const wall = (cx, cz, lx, lz, y0 = 0, h = H) => {
      this.b(key, cx, y0, cz, lx, h, lz, { bevel: 0.03, masks: [0.35, 0.5, 0] });
      A.box('concrete', cx, y0 + h / 2, cz, lx, h, lz);
    };
    const line = (len, holes, put) => {
      let from = -len / 2;
      for (const [c, ww, sill, head] of [...holes, [len / 2 + 50, 100, 0, 0]].sort((a, b) => a[0] - b[0])) {
        const a = Math.min(c - ww / 2, len / 2);
        if (a > from) put((from + a) / 2, a - from, 0, H);
        if (ww < 99) {
          if (sill > 0) put(c, ww, 0, sill);
          put(c, ww, head, H - head);
        }
        from = c + ww / 2;
      }
    };
    const row = (zz, holes, out) => {
      line(w, holes, (c, l, y, h) => wall(x + c, zz, l, T, y, h));
      const ry = out > 0 ? 0 : Math.PI;
      for (const [c, ww, sill, head] of holes) {
        this.b('concrete_pale', x + c, head - 0.02, zz + out * 0.08, ww + 0.4, 0.24, T + 0.1, { bevel: 0.03 });
        this.vines(x + c, head + 0.1, zz + out * 0.32, ww, ry, Math.round(ww * 2.2 * this.density + 1), sill ? 0.8 : 0.6);
      }
      for (const s of [-1, 1]) this.ivy(x + s * w * 0.27, 0, zz + out * 0.21, w * 0.42, H + 0.3, ry, 0.5);
    };
    const side = (xx, holes, out) => {
      line(d, holes, (c, l, y, h) => wall(xx, z + c, T, l, y, h));
      const ry = (out * Math.PI) / 2;
      for (const [c, ww, , head] of holes) {
        this.b('concrete_pale', xx + out * 0.08, head - 0.02, z + c, T + 0.1, 0.24, ww + 0.4, { bevel: 0.03 });
        this.vines(xx + out * 0.32, head + 0.1, z + c, ww, ry, Math.round(ww * 2 * this.density + 1), 0.6);
      }
      this.ivy(xx + out * 0.21, 0, z - Math.sign(holes[0][0]) * 3.2, d * 0.42, H + 0.3, ry, 0.6);
    };
    const inner = -sz * (d / 2 - T / 2);
    const outer = sz * (d / 2 - T / 2);
    row(z + inner, [[-sx * 5, 2.8, 0, 2.9], [sx * 1.2, 3.6, 1.05, 2.7]], -sz);
    row(z + outer, [[-sx * 1, 4.4, 0, 3.0], [sx * 5.4, 2.2, 1.05, 2.6]], sz);
    side(x - sx * (w / 2 - T / 2), [[sz * 1.0, 2.8, 0, 2.9]], -sx);
    side(x + sx * (w / 2 - T / 2), [[-sz * 1.6, 2.8, 0, 2.9]], sx);

    // Floor and roof. The deck counts as metal, which is how the machines' map
    // knows to look underneath it for the floor.
    this.b('slab', x, 0, z, w - 0.2, WALK, d - 0.2, { bevel: 0.01, masks: [0.4, 0.4, 0], solid: 'concrete' });
    // The roof has come open over the middle: old rooflight bars and nothing in
    // them, so the sun gets in. You can still walk across.
    const ow = 4.4;
    const od = 5.2;
    const W2 = w + 0.5;
    const D2 = d + 0.5;
    const roof = { bevel: 0.05, masks: [0.6, 0.6, 0] };
    for (const s of [-1, 1]) {
      this.b('concrete', x + s * (W2 + ow) * 0.25, H, z, (W2 - ow) / 2, 0.3, D2, roof);
      this.b('concrete', x, H, z + s * (D2 + od) * 0.25, ow, 0.3, (D2 - od) / 2, roof);
      this.vines(x + s * ow * 0.5, H + 0.05, z, od, Math.PI / 2, Math.round(9 * this.density), 1.5);
      this.vines(x, H + 0.05, z + s * od * 0.5, ow, 0, Math.round(8 * this.density), 1.7);
    }
    for (let i = 0; i <= 10; i++) this.b('rust', x - ow / 2 + (i * ow) / 10, H + 0.2, z, 0.05, 0.08, od, { bevel: 0.008 });
    for (let i = 0; i <= 3; i++) this.b('rust', x, H + 0.16, z - od / 2 + (i * od) / 3, ow, 0.07, 0.07, { bevel: 0.008 });
    for (let i = 0; i < 9; i++) A.put('fern', x + rng.range(-2, 2), WALK, z + rng.range(-2.4, 2.4), rng.float() * 6, rng.range(0.6, 1.2), [1.1, 1.1, 0.95]);
    A.box('metal', x, H + 0.15, z, w + 0.5, 0.3, d + 0.5);
    for (const s of [-1, 1]) {
      this.vines(x, H + 0.1, z + s * (d / 2 + 0.3), w, s > 0 ? 0 : Math.PI, Math.round(15 * this.density), 1.8);
      this.vines(x + s * (w / 2 + 0.3), H + 0.1, z, d, (s * Math.PI) / 2, Math.round(10 * this.density), 1.8);
    }
    // Inside: beams, pillars, daylight from the doors, and what was left behind.
    for (const t of [-5.2, 5.2]) this.b('concrete_dark', x + t, H - 0.34, z, 0.34, 0.34, d - 0.8);
    for (const px of [-3.2, 3.2]) {
      this.b('concrete', x + px, 0, z, 0.6, H, 0.6, { solid: 'concrete' });
      this.ivy(x + px, 0, z + 0.32, 0.5, 3.4, 0, 0.75, 0.8);
    }
    this.light([1.0, 0.92, 0.72], x, 3.2, z, 20, 14, 4);

    if (q.hall === 'market') {
      for (let i = 0; i < 3; i++) this.stall(x - 5 + i * 5, z + 1.6 * (i % 2 ? 1 : -1), i);
    } else if (q.hall === 'library') {
      for (let i = 0; i < 5; i++) {
        if (i === 2) continue;
        this.shelf(x - 5.4 + i * 2.7, z - 2.6);
        this.shelf(x - 5.4 + i * 2.7, z + 2.8);
      }
    } else if (q.hall === 'garage') {
      this.car(x - 1, z + 0.4, 0.35, 'paint_red');
      this.crate(x + 5.4, WALK, z - 2.2, 1.3);
      this.crate(x + 5.2, WALK, z - 0.7, 1.05);
      this.crate(x - 6, WALK, z + 3.6, 1.25);
    } else {
      // long potting bench and three raised beds, gone completely wild
      this.b('wood', x, 0, z + 2.7, 8, 1.1, 0.9, { solid: 'wood', bevel: 0.03 });
      for (let i = 0; i < 9; i++) A.put('fern', x - 3.7 + i * 0.92, 1.06, z + 2.7 + rng.range(-0.2, 0.2), rng.float() * 6, rng.range(0.6, 1.1), [1, 1, 1]);
      for (const [px, pz] of [[-5, -2.8], [5, -2.6], [0.4, -2.2]]) {
        this.b('wood', x + px, 0, z + pz, 1.7, 1.0, 1.7, { solid: 'wood', bevel: 0.04 });
        this.bush(x + px, 0.95, z + pz, 0.75, 4);
      }
    }
    for (let i = 0; i < 12; i++) {
      const px = x + rng.range(-7, 7);
      const pz = z + rng.range(-5, 5);
      if (i < 7) A.put('fern', px, WALK, pz, rng.float() * 6, rng.range(0.5, 1), [0.9, 0.9, 0.9]);
      else this.q(i % 2 ? 'wood' : 'concrete', px, WALK, pz, rng.range(0.3, 1.1), 0.05, rng.range(0.1, 0.4), rng.float() * 6);
    }

    // Roof: broken parapets with gaps for the stair and the bridges.
    const par = (cx, cz, lx, lz) => {
      this.b('concrete', cx, DECK_Y, cz, lx, 0.95, lz, { bevel: 0.05, solid: 'metal', masks: [0.6, 0.5, 0] });
      this.b('concrete_pale', cx, DECK_Y + 0.93, cz, lx + 0.06, 0.08, lz + 0.1, { bevel: 0.02 });
      const ry = lx > lz ? 0 : Math.PI / 2;
      this.vines(cx, DECK_Y + 1.0, cz, Math.max(lx, lz), ry, Math.round(7 * this.density + 1), 1.6);
    };
    par(x - sx * 6.4, z - sz * 5.9, 2.8, 0.25);
    par(x + sx * 4.4, z - sz * 5.9, 6.2, 0.25);
    par(x - sx * 7.9, z + sz * 3.6, 0.25, 4.0);
    par(x + sx * 7.9, z - sz * 3.4, 0.25, 4.6);
    this.vent(x - sx * 3.6, DECK_Y, z + sz * 1.4);
    this.vent(x + sx * 3.7, DECK_Y, z - sz * 1.2);
    this.crate(x + sx * 5.6, DECK_Y, z + sz * 3.2, 1.2);
    this.tree(x - sx * 5.6, z + sz * 3.4, { y: DECK_Y - 0.05, h: 3.6, r: 0.1, solid: false });
    for (let i = 0; i < 26; i++) {
      const px = x + rng.range(-7.6, 7.6);
      const pz = z + rng.range(-5.6, 5.6);
      A.put('fern', px, DECK_Y - 0.02, pz, rng.float() * 6, rng.range(0.35, 0.9), [1.1, 1.1, 0.9]);
    }

    // Stair up from the lane, hugging the inner wall.
    this.stairs(x + sx * 8.0, z - sz * 7.05, -sx, 9.2, 1.9, DECK_Y);
    this.b('steel_old', x + sx * 0.6, 3.05, z - sz * (d / 2 + 0.05), 4.4, 0.95, 0.12, { rz: 0.03 });
    this.poster({ market: 0, library: 7, garage: 1, greenhouse: 3 }[q.hall], x + sx * 0.6, 3.52, z - sz * (d / 2 + 0.12), 3.6, 0.8, sz > 0 ? Math.PI : 0);
  }

  /** Straight flight along x. (x,z) is the foot, `dir` the way it climbs. */
  stairs(x, z, dir, run, width, rise) {
    const n = Math.round(rise / 0.18);
    const g = this.A.cache(`step${width}`, () => chamferBox(run / n + 0.03, 0.12, width, 0.015));
    for (let i = 0; i < n; i++) {
      const px = x + dir * (i + 0.5) * (run / n);
      const py = ((i + 1) * rise) / n - 0.06;
      this.A.add('concrete', g, newTrs(px, py, z, 0, 1, 1, 1, this.rng.range(-0.012, 0.012), 0), { masks: [0.7, 0.4, 0] });
      if (this.rng.float() < 0.3) this.A.put('fern', px, py + 0.05, z + (this.rng.float() < 0.5 ? 1 : -1) * width * 0.42, this.rng.float() * 6, this.rng.range(0.3, 0.6), [1, 1, 1]);
    }
    const len = Math.hypot(run, rise);
    const a = Math.atan2(rise, run) * dir;
    for (const s of [-1, 1]) {
      this.b('concrete_dark', x + (dir * run) / 2, rise / 2 - 0.4, z + s * (width / 2 + 0.05), len, 0.4, 0.12, { rz: a, bevel: 0.02 });
      this.b('rust', x + (dir * run) / 2, rise / 2 + 0.72, z + s * (width / 2 + 0.05), len, 0.055, 0.055, { rz: a, bevel: 0.01 });
      for (let i = 0; i <= 4; i++) this.b('rust', x + dir * (i / 4) * run, (i / 4) * rise, z + s * (width / 2 + 0.05), 0.05, 0.9, 0.05, { bevel: 0.008 });
    }
    const ramp = new THREE.BufferGeometry();
    const hw = width / 2;
    const X = dir * run;
    ramp.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -hw, X, rise, -hw, X, rise, hw, 0, 0, hw, X, 0, -hw, X, 0, hw], 3));
    ramp.setIndex(dir > 0 ? [0, 2, 1, 0, 3, 2, 0, 1, 4, 3, 5, 2, 1, 2, 5, 1, 5, 4] : [0, 1, 2, 0, 2, 3, 0, 4, 1, 3, 2, 5, 1, 5, 2, 1, 4, 5]);
    this.A.collideGeo('metal', ramp, newTrs(x, 0, z));
    ramp.dispose();
  }

  /** The footbridge at roof level that joins the four halls. */
  walkway() {
    const { A, rng } = this;
    const Y = DECK_Y;
    const W = 2.4;
    const run = (alongX, c, from, to) => {
      const len = to - from;
      const m = (from + to) / 2;
      const p = (t, y) => (alongX ? [t, y, c] : [c, y, t]);
      const s = (l, h, w) => (alongX ? [l, h, w] : [w, h, l]);
      const seg = Math.round(len / 3);
      for (let i = 0; i < seg; i++) this.b('concrete', ...p(from + (len / seg) * (i + 0.5), Y - 0.2 + rng.range(-0.012, 0.004)), ...s(len / seg - 0.03, 0.2, W), { bevel: 0.025, masks: [0.5, 0.6, 0] });
      A.box('metal', ...p(m, Y - 0.07), ...s(len, 0.14, W));
      for (const e of [-1, 1]) {
        const q = (t, y) => (alongX ? [t, y, c + e * (W / 2 + 0.03)] : [c + e * (W / 2 + 0.03), y, t]);
        this.b('rust', ...q(m, Y - 0.62), ...s(len, 0.5, 0.16), { bevel: 0.02 });
        this.b('rust', ...q(m, Y + 0.98), ...s(len, 0.06, 0.06), { bevel: 0.01 });
        this.b('rust', ...q(m, Y + 0.5), ...s(len, 0.035, 0.035), { bevel: 0.006 });
        for (let t = from; t <= to + 0.01; t += len / Math.round(len / 2.4)) this.b('rust', ...q(t, Y), 0.06, 1.0, 0.06, { bevel: 0.01 });
        A.box('metal', ...q(m, Y + 0.5), ...s(len, 1.0, 0.06));
        const [vx, , vz] = q(m, 0);
        this.vines(vx, Y - 0.15, vz, len, alongX ? 0 : Math.PI / 2, Math.round(len * 1.5 * this.density), 1.7);
        this.vines(vx, Y + 0.95, vz, len, alongX ? 0 : Math.PI / 2, Math.round(len * 0.6 * this.density), 1);
      }
      for (let t = from + 4; t < to; t += 9) {
        if (Math.abs(t) < 6) continue;
        const [px, , pz] = p(t, 0);
        this.b('concrete', px, 0, pz, 0.7, Y - 0.4, 0.7, { solid: 'concrete', bevel: 0.08 });
        for (const r of [0, 1.571, 3.1416, 4.712]) this.ivy(px + Math.sin(r) * 0.36, 0, pz + Math.cos(r) * 0.36, 0.6, 4, r, 0.7, 0.9);
      }
      for (let t = from; t < to; t += 1.1) if (rng.float() < 0.55) A.put('fern', ...p(t, Y - 0.02).map((v, i) => (i === (alongX ? 2 : 0) ? v + (rng.float() < 0.5 ? 1 : -1) * rng.range(0.7, 1.1) : v)), rng.float() * 6, rng.range(0.3, 0.7), [1.1, 1.1, 0.9]);
    };
    // North and south runs sit just behind the halls, east and west outside them.
    for (const s of [-1, 1]) {
      run(true, s * 38.45, -22.6, 22.6);
      run(false, s * 40.45, -24.6, 24.6);
      for (const t of [-1, 1]) {
        this.b('concrete', t * 23.7, Y - 0.14, s * 38.45, 2.4, 0.14, 2.4, { bevel: 0.015, solid: 'metal' });
        this.b('concrete', s * 40.45, Y - 0.14, t * 25.6, 2.4, 0.14, 2.2, { bevel: 0.015, solid: 'metal' });
      }
      this.b('steel_old', 0, Y - 1.35, s * 37.12, 5.6, 1.1, 0.1, { rz: s * 0.03 });
      this.poster(s > 0 ? 1 : 4, 0, Y - 0.8, s * 37.05, 4.6, 0.95, s > 0 ? Math.PI : 0);
      this.b('steel_old', s * 39.12, Y - 1.35, 0, 0.1, 1.1, 5.6);
      this.poster(s > 0 ? 5 : 6, s * 39.05, Y - 0.8, 0, 4.6, 0.95, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  }

  // ------------------------------------------------------------------ props --
  /** Cover the size of a crate: timber boxes, a skip, a block of masonry. */
  crate(x, y, z, s = 1.2) {
    const { A, rng } = this;
    const r = rng.range(-0.25, 0.25);
    A.box('wood', x, y + s / 2, z, s, s, s, r);
    if (rng.float() < 0.62) {
      this.b('wood', x, y + 0.02, z, s * 0.95, s * 0.95, s * 0.95, { ry: r, bevel: 0.02, masks: [0.4, 0.7, 0] });
      for (const [a, b] of [[1, 0], [0, 1]]) for (const k of [-1, 1]) {
        const o = k * s * 0.4;
        const c = Math.cos(r);
        const n = Math.sin(r);
        this.b('wood', x + (b ? c * o : 0), y, z - (b ? n * o : 0), s * (a ? 1.02 : 0.13), s, s * (b ? 1.02 : 0.13), { ry: r, bevel: 0.012, masks: [0.6, 0.4, 0] });
      }
      this.b('wood', x, y + s * 0.42, z, s * 1.02, s * 0.13, s * 1.02, { ry: r, bevel: 0.012 });
    } else {
      this.b('concrete', x, y, z, s, s * 0.96, s, { ry: r, bevel: 0.12 * s, masks: [0.7, 0.5, 0] });
      for (let i = 0; i < 4; i++) this.q('rust', x + rng.range(-0.3, 0.3) * s, y + s * 0.9, z + rng.range(-0.3, 0.3) * s, 0.02, rng.range(0.2, 0.55), 0.02, 0, rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
    }
    if (rng.float() < 0.7) this.ivyTop(x, y + s, z, s * 0.5, r);
    A.put('fern', x + Math.cos(r) * s * 0.62, y, z + rng.range(-0.3, 0.3), rng.float() * 6, 0.75, [1, 1, 1]);
  }

  /** A mat of ivy lying on something flat. */
  ivyTop(x, y, z, r, ry = 0) {
    const c = this.rng.range(0.9, 1.4);
    this.A.putS(`ivy${Math.floor(this.rng.float() * 3)}`, x, y + 0.02, z, ry, r * 1.1, r * 1.1, r * 1.4, [c, c, c * 0.85], -Math.PI / 2, 0);
  }

  barrier(x, z, ry, y = 0) {
    const g = this.A.cache('jersey', () => {
      const p = polyPrism([[-0.42, 0], [0.42, 0], [0.3, 0.3], [0.17, 0.52], [0.14, 1.02], [-0.14, 1.02], [-0.17, 0.52], [-0.3, 0.3]], 2.5, { bevel: 0.025 });
      p.rotateX(Math.PI / 2);
      p.computeBoundingBox();
      p.translate(0, -p.boundingBox.min.y, -(p.boundingBox.min.z + p.boundingBox.max.z) / 2);
      return p;
    });
    this.A.add('concrete_pale', g, newTrs(x, y, z, ry, 1, 1, 1, 0, this.rng.range(-0.05, 0.05)), { masks: [0.6, 0.6, 0] });
    this.A.box('concrete', x, y + 0.52, z, 0.5, 1.04, 2.55, ry);
    const s = this.rng.float() < 0.5 ? 1 : -1;
    this.ivy(x + Math.cos(ry) * 0.24 * s, y, z - Math.sin(ry) * 0.24 * s, 2.2, 1.0, ry + (s * Math.PI) / 2, 0.62, 0.7);
  }

  vent(x, y, z) {
    this.b('steel_old', x, y, z, 2.2, 1.15, 1.5, { bevel: 0.05, solid: 'metal', masks: [0.6, 0.8, 0] });
    this.b('rust', x, y + 1.1, z, 1.7, 0.1, 1.2, { bevel: 0.02 });
    for (let i = 0; i < 4; i++) this.b('rust', x, y + 0.25 + i * 0.2, z, 2.23, 0.05, 1.1, { bevel: 0.01 });
    this.ivyTop(x + 0.5, y + 1.2, z, 0.7);
    this.ivy(x, y, z + 0.76, 2, 1.1, 0, 0.55, 0.7);
  }

  stall(x, z, i) {
    this.b('wood', x, 0, z, 2.6, 1.05, 1.1, { bevel: 0.03, solid: 'wood', masks: [0.5, 0.6, 0] });
    this.b('wood', x, 1.05, z, 2.8, 0.06, 1.3, { bevel: 0.015 });
    for (const s of [-1, 1]) this.b('rust', x + s * 1.25, 1.1, z, 0.06, 1.5, 0.06, { bevel: 0.01 });
    this.b('cloth', x, 2.5, z, 3.0, 0.04, 1.7, { bevel: 0.01, rx: 0.16, rz: i % 2 ? 0.07 : -0.04 });
    this.vines(x, 2.5, z + 0.8, 2.8, 0, 5, 0.9);
    for (let k = 0; k < 5; k++) {
      const c = ['wood', 'rust', 'paint_cream'][k % 3];
      this.b(c, x - 1.0 + k * 0.48, 1.11, z + this.rng.range(-0.3, 0.3), 0.32, 0.14 + this.rng.float() * 0.16, 0.32, { ry: this.rng.range(0, 1), bevel: 0.02 });
    }
  }

  /** A bookcase, both sides, with what the damp left of the books. */
  shelf(x, z) {
    const { A, rng } = this;
    A.box('wood', x, 1.25, z, 1.1, 2.5, 1.5);
    this.b('wood', x, 0, z, 0.08, 2.5, 1.5, { bevel: 0.01 });
    for (const s of [-1, 1]) {
      this.b('wood', x, 0, z + s * 0.72, 1.1, 2.5, 0.07, { bevel: 0.01 });
    }
    for (let i = 0; i < 6; i++) {
      this.b('wood', x, 0.1 + i * 0.46, z, 1.08, 0.05, 1.42, { bevel: 0.008 });
      if (i === 5) continue;
      for (const s of [-1, 1]) {
        let t = -0.64;
        while (t < 0.62) {
          const w = rng.range(0.03, 0.08);
          if (rng.float() < 0.72) this.q(['paint_red', 'paint_teal', 'paint_cream', 'cloth', 'wood'][Math.floor(rng.float() * 5)], x + s * 0.33, 0.15 + i * 0.46, z + t, 0.24, rng.range(0.22, 0.34), w, 0, rng.float() < 0.15 ? 0.25 : 0);
          t += w + 0.006;
        }
      }
    }
    this.ivy(x + 0.5, 0, z, 1.2, 2.6, Math.PI / 2, 0.45, 0.8);
  }

  /** A saloon car from before. Side profiles, real wheel arches, no glass. */
  car(x, z, ry, key) {
    const { A, rng } = this;
    const gy = this.groundY(x, z) - 0.06;
    const m = newTrs(x, gy, z, ry, 1, 1, 1, 0, rng.range(-0.02, 0.02));
    const prof = (id, pts, width, bevel) =>
      A.cache(id, () => {
        const s = new THREE.Shape();
        pts.forEach((p, i) => {
          if (p.length === 2) i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]);
          else s.absarc(p[0], p[1], p[2], p[3], p[4], p[5]);
        });
        s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: 9 });
        g.translate(0, 0, -width / 2 + bevel);
        g.computeVertexNormals();
        return g;
      });
    const body = prof('carbody', [[-2.2, 0.38], [-2.24, 0.74], [-2.1, 0.9], [-1.0, 0.95], [1.0, 0.92], [2.05, 0.8], [2.2, 0.62], [2.16, 0.36], [1.79, 0.34], [1.38, 0.34, 0.41, 0, Math.PI, false], [-0.97, 0.3], [-1.38, 0.34, 0.41, 0, Math.PI, false], [-1.79, 0.34]], 1.76, 0.07);
    const roof = prof('carroof', [[-1.36, 1.4], [-0.95, 1.47], [0.2, 1.47], [0.42, 1.42], [0.2, 1.41], [-1.0, 1.4]], 1.36, 0.04);
    A.add(key, body, m, { masks: [0.7, 0.8, 0] });
    A.add(key, roof, m, { masks: [0.9, 0.7, 0] });
    const at = (k, lx, ly, lz, sx, sy, sz, rz = 0, rx = 0) => {
      const g = A.cache('unit', () => new THREE.BoxGeometry(1, 1, 1));
      A.add(k, g, m.clone().multiply(newTrs(lx, ly, lz, 0, sx, sy, sz, rx, rz)), { masks: [0.5, 0.6, 0] });
    };
    at('hollow', -0.35, 0.93, 0, 1.9, 0.05, 1.42);
    for (const s of [-1, 1]) {
      at(key, 0.72, 1.17, s * 0.68, 0.06, 0.64, 0.06, 0.72, 0);
      at(key, -0.35, 1.17, s * 0.7, 0.08, 0.5, 0.05);
      at(key, -1.55, 1.16, s * 0.68, 0.1, 0.56, 0.06, -0.62, 0);
      at('hollow', 0.32, 0.65, s * 0.885, 0.015, 0.5, 0.01);
      at('hollow', -0.85, 0.65, s * 0.885, 0.015, 0.5, 0.01);
      at('rust', 0.02, 0.8, s * 0.89, 0.16, 0.03, 0.03);
      for (const t of [-1.38, 1.38]) {
        const w = A.cache('wheel', () => new THREE.CylinderGeometry(0.33, 0.33, 0.2, 18).rotateX(Math.PI / 2));
        const h = A.cache('hub', () => new THREE.CylinderGeometry(0.19, 0.19, 0.22, 12).rotateX(Math.PI / 2));
        const flat = rng.float() < 0.6 ? 0.86 : 1;
        A.add('rubber', w, m.clone().multiply(newTrs(t, 0.3, s * 0.76, 0, 1.03, flat, 1)), { masks: [0.3, 0.7, 0] });
        A.add('rust', h, m.clone().multiply(newTrs(t, 0.3, s * 0.765)), { masks: [0.4, 0.5, 0] });
        at('hollow', t, 0.34, s * 0.6, 0.72, 0.62, 0.3);
      }
      const lamp = A.cache('lamp', () => new THREE.CylinderGeometry(0.115, 0.115, 0.05, 14).rotateZ(Math.PI / 2));
      A.add('glass_old', lamp, m.clone().multiply(newTrs(2.24, 0.63, s * 0.6)));
      at('paint_red', -2.27, 0.68, s * 0.62, 0.04, 0.12, 0.26);
    }
    at('hollow', 2.225, 0.62, 0, 0.03, 0.16, 0.8);
    for (let i = -2; i < 3; i++) at('rust', 2.24, 0.62, i * 0.16, 0.02, 0.15, 0.03);
    at('rust', 2.28, 0.4, 0, 0.12, 0.13, 1.7);
    at('rust', -2.32, 0.42, 0, 0.12, 0.13, 1.7);
    at('cloth', -0.1, 0.95, 0.35, 0.5, 0.5, 0.5, 0.2);
    A.box('metal', x, gy + 0.62, z, 4.5, 1.0, 1.9, ry);
    const c = new THREE.Vector3(-0.3, 1.28, 0).applyMatrix4(m);
    A.box('metal', c.x, c.y, c.z, 2.0, 0.42, 1.5, ry);
    // It has been a planter for longer than it was a car.
    const v = new THREE.Vector3();
    for (const [lx, ly, lz, r] of [[1.4, 0.9, 0.2, 0.8], [-0.4, 1.5, 0.1, 0.8], [-1.8, 0.95, -0.2, 0.6]]) if (rng.float() < 0.8) {
      v.set(lx, ly, lz).applyMatrix4(m);
      this.ivyTop(v.x, v.y, v.z, r, ry);
    }
    for (const s of [-1, 1]) {
      v.set(rng.range(-1, 1), 0, s * 0.92).applyMatrix4(m);
      this.ivy(v.x, gy, v.z, 2.6, 0.9, ry + (s > 0 ? 0 : Math.PI), 0.5, 0.65);
    }
    if (rng.float() < 0.5) {
      v.set(-0.2, 0.95, -0.2).applyMatrix4(m);
      this.bush(v.x, v.y - 0.15, v.z, 0.55, 3);
    }
  }

  container(x, z, ry, key, y = 0) {
    this.b(key, x, y, z, 6, 2.55, 2.4, { ry, bevel: 0.04, solid: 'metal', masks: [0.7, 0.8, 0] });
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const t = -2.75 + (5.5 * i) / (n - 1);
      this.b(key, x + c * t, y + 0.16, z - s * t, 0.17, 2.2, 2.5, { ry, bevel: 0.03, masks: [0.7, 0.8, 0] });
    }
    for (const t of [-2.95, 2.95]) this.b('rust', x + c * t, y - 0.01, z - s * t, 0.18, 2.6, 2.52, { ry, bevel: 0.03 });
    // The two short ends: a ribbed wall, and doors with their locking bars.
    for (const e of [-1, 1]) {
      const px = x + c * 3.03 * e;
      const pz = z - s * 3.03 * e;
      if (e < 0) {
        for (let i = 0; i < 6; i++) this.b(key, px + s * (-0.95 + i * 0.38), y + 0.2, pz + c * (-0.95 + i * 0.38), 0.07, 2.1, 0.2, { ry, bevel: 0.03, masks: [0.7, 0.8, 0] });
      } else {
        for (const t of [-0.57, 0.57]) this.b(key, px + s * t, y + 0.18, pz + c * t, 0.06, 2.16, 1.08, { ry, bevel: 0.025, masks: [0.8, 0.8, 0] });
        for (const t of [-0.8, -0.32, 0.32, 0.8]) this.b('steel_old', px + c * 0.05 + s * t, y + 0.12, pz - s * 0.05 + c * t, 0.045, 2.3, 0.045, { ry, bevel: 0.012 });
        for (const t of [-0.56, 0.56]) this.b('rust', px + c * 0.08 + s * t, y + 1.05, pz - s * 0.08 + c * t, 0.04, 0.06, 0.5, { ry, bevel: 0.012 });
      }
    }
    for (const e of [-1, 1]) {
      this.ivy(x + s * 1.26 * e, y, z + c * 1.26 * e, 5.6, 2.6, ry + (e > 0 ? 0 : Math.PI), y ? 0.42 : 0.55, 0.8);
      this.vines(x + s * 1.24 * e, y + 2.56, z + c * 1.24 * e, 5.6, ry, 7, 1.4);
    }
    for (const t of [-1.8, 0.4, 2]) this.ivyTop(x + c * t, y + 2.56, z - s * t, 1.0, ry);
  }

  /** A bus that never reached its stop. Same bulk as a container. */
  bus(x, z, ry, key) {
    const { A, rng } = this;
    const m = newTrs(x, 0, z, ry, 1, 1, 1, 0, 0.012);
    const at = (k, lx, ly, lz, sx, sy, sz, bevel = 0.04) => {
      const g = A.cache(`v${sx},${sy},${sz}`, () => chamferBox(sx, sy, sz, Math.min(bevel, sx * 0.3, sy * 0.3, sz * 0.3)));
      A.add(k, g, m.clone().multiply(newTrs(lx, ly, lz)), { masks: [0.7, 0.8, 0] });
    };
    at(key, 0, 0.88, 0, 6.2, 1.0, 2.36, 0.1);
    at(key, 0, 2.52, 0, 6.2, 0.2, 2.3, 0.09);
    at('hollow', 0, 1.85, 0, 5.9, 1.05, 1.9, 0.02);
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 5; i++) at(key, -3 + i * 1.2, 1.9, s * 1.12, 0.12, 1.1, 0.08);
      for (let i = 0; i < 5; i++) if (rng.float() < 0.45) at('glass_old', -2.4 + i * 1.2, 1.9, s * 1.1, 1.05, 1.0, 0.02, 0.004);
      at('rust', 0, 1.18, s * 1.19, 6.1, 0.07, 0.03);
      for (const t of [-2, 2]) {
        const w = A.cache('buswheel', () => new THREE.CylinderGeometry(0.44, 0.44, 0.28, 18).rotateX(Math.PI / 2));
        A.add('rubber', w, m.clone().multiply(newTrs(t, 0.4, s * 0.98)), { masks: [0.3, 0.7, 0] });
        at('hollow', t, 0.72, s * 1.17, 1.1, 0.5, 0.04);
      }
      at(key, 3.08, 1.9, s * 1.05, 0.1, 1.1, 0.12);
    }
    at('rust', 3.12, 0.55, 0, 0.14, 0.24, 2.3);
    at('glass_old', 3.09, 1.9, 0.4, 0.02, 0.9, 1.0, 0.004);
    this.poster(1, ...new THREE.Vector3(0.4, 0.82, 1.2).applyMatrix4(m).toArray(), 2.2, 0.55, ry);
    A.box('metal', x, 1.3, z, 6.1, 2.6, 2.4, ry);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    for (const e of [-1, 1]) {
      this.ivy(x + s * 1.2 * e, 0, z + c * 1.2 * e, 5.8, 2.5, ry + (e > 0 ? 0 : Math.PI), 0.5, 0.95);
      this.vines(x + s * 1.2 * e, 2.62, z + c * 1.2 * e, 5.8, ry, 9, 1.3);
    }
    for (const t of [-2, 0, 2]) this.ivyTop(x + c * t, 2.62, z - s * t, 1.1, ry);
    this.bush(x - c * 1.5, 2.5, z + s * 1.5, 0.7, 3);
  }

  lamp(x, z, ry) {
    const { rng } = this;
    const y = this.groundY(x, z);
    const tilt = rng.range(-0.09, 0.09);
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    this.b('rust', x, y, z, 0.34, 0.9, 0.34, { bevel: 0.05, solid: 'metal' });
    const pts = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      const o = t > 0.72 ? Math.pow((t - 0.72) / 0.28, 1.6) * 1.9 : 0;
      pts.push([x + nx * o + tilt * t * 3, y + 0.6 + 5.6 * Math.min(1, t * 1.1) + (t > 0.9 ? -0.1 : 0), z + nz * o + tilt * t * 2, 0.065]);
    }
    this.A.addOnce('rust', limb(pts, 7));
    const e = pts[9];
    this.b('steel_old', e[0], e[1] - 0.1, e[2], 0.3, 0.14, 0.7, { ry, bevel: 0.04 });
    // a climber has the post to itself
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const p = pts[Math.min(8, Math.floor(t * 8))];
      const a = i * 2.2;
      this.A.put(`ivy${i % 3}`, p[0] + Math.cos(a) * 0.06, y + 0.5 + t * 4.6, p[2] + Math.sin(a) * 0.06, Math.PI / 2 - a, 0.42 * (1.15 - t * 0.5), [1.1, 1.15, 0.9]);
    }
    this.vines(e[0], e[1] - 0.05, e[2], 0.5, ry, 3, 1.8);
  }

  /** An old advertising board. */
  kiosk(x, z, ry, i = 0) {
    const y = this.groundY(x, z);
    this.b('steel_old', x, y, z, 1.3, 2.5, 0.5, { ry, bevel: 0.05, solid: 'metal', masks: [0.6, 0.8, 0] });
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    for (const s of [-1, 1]) this.poster(i * 2 + (s > 0 ? 1 : 0), x + nx * 0.262 * s, y + 1.45, z + nz * 0.262 * s, 1.08, 1.7, ry + (s < 0 ? Math.PI : 0));
    this.ivy(x + nx * 0.28, y, z + nz * 0.28, 1.3, 2.5, ry, 0.4, 0.8);
    this.vines(x, y + 2.5, z, 1.3, ry, 5, 1.4);
  }

  vending(x, z, ry) {
    const y = this.groundY(x, z);
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    this.b('paint_red', x, y, z, 1.05, 2.05, 0.85, { ry, bevel: 0.05, solid: 'metal', masks: [0.7, 0.8, 0] });
    this.q('hollow', x + nx * 0.42 - nz * 0.12, y + 0.62, z + nz * 0.42 + nx * 0.12, 0.64, 1.22, 0.02, ry);
    for (let r = 0; r < 4; r++) this.b(['rust', 'paint_teal', 'paint_cream', 'rust'][r], x + nx * 0.44 - nz * 0.12, y + 0.72 + r * 0.29, z + nz * 0.44 + nx * 0.12, 0.6, 0.04, 0.05, { ry, bevel: 0.01 });
    this.ivy(x + nx * 0.44, y, z + nz * 0.44, 1.0, 2.0, ry, 0.5, 0.7);
    this.ivyTop(x, y + 2.06, z, 0.6, ry);
  }

  planter(x, z, lx, lz) {
    const y = this.groundY(x, z);
    this.b('concrete', x, y, z, lx, 0.92, lz, { bevel: 0.07, solid: 'concrete', masks: [0.5, 0.6, 0] });
    this.b('concrete_pale', x, y + 0.9, z, lx + 0.16, 0.12, lz + 0.16, { bevel: 0.03 });
    const L = Math.max(lx, lz);
    const along = lx > lz;
    for (let t = -L / 2 + 0.5; t < L / 2; t += 0.85) this.bush(x + (along ? t : 0), y + 0.85, z + (along ? 0 : t), 0.55, 3, 1.1);
    for (const s of [-1, 1]) this.vines(x + (along ? 0 : (s * lx) / 2 + s * 0.1), y + 1.0, z + (along ? (s * lz) / 2 + s * 0.1 : 0), L * 0.9, along ? 0 : Math.PI / 2, Math.round(L * 2), 0.9);
  }

  // ------------------------------------------------------------- set pieces --
  square() {
    Q.forEach(({ sx, sz }, i) => {
      // An L of planters that shapes each corner, a board and a lamp in it.
      this.planter(sx * 14.4, sz * 11.2, 5.6, 1.1);
      this.planter(sx * 11.2, sz * 15.8, 1.1, 5.0);
      this.kiosk(sx * 17.6, sz * 17.2, sx * sz > 0 ? 0.78 : -0.78, i % 3);
      this.lamp(sx * 19.6, sz * 10.4, (-sx * Math.PI) / 2);
      this.tree(sx * 15.6, sz * 15.4, { h: 7.5, r: 0.2, lean: 0.25 });
      this.light([1.0, 0.8, 0.5], sx * 16, 3.6, sz * 13, 5, 12, 2);
    });
    this.car(6.8, 14.6, 1.9, 'paint_teal');
    this.car(-15.6, 3.8, 0.4, 'paint_red');
    this.car(-5.6, -16.4, 1.25, 'paint_cream');
    this.car(16.4, -3.4, 3.4, 'paint_teal');
    for (const [x, z, r] of [[-4.6, 13.4, 1.4], [-7.2, 12.6, 1.9], [5, -13.4, 1.7], [13.2, 4.8, 0.2], [-13.4, -5.2, 0.1], [-13.2, -8, 0.05]]) this.barrier(x, z, r);
    this.crate(10.4, 0, -7.6, 1.3);
    this.crate(11.7, 0, -8.3, 1.0);
    this.crate(-10.8, 0, 8.2, 1.35);
  }

  streets() {
    // North and south: barricades and wrecks. East and west: freight.
    this.barrier(-4.5, 24.8, Math.PI / 2);
    this.barrier(0.3, 25.2, Math.PI / 2 + 0.06);
    this.car(3.6, 30.6, 1.45, 'paint_cream');
    this.bus(-2.6, 34.2, 0.12, 'paint_teal');
    this.barrier(5.1, -25.4, Math.PI / 2);
    this.barrier(0.3, -25.0, Math.PI / 2 - 0.05);
    this.container(3.2, -32.4, 1.5, 'paint_red');
    this.crate(-2.8, 0, -29.6, 1.35);
    this.crate(-3.9, 0, -30.8, 1.35);
    this.crate(-3.2, 1.35, -30.1, 1.05);
    this.container(29.4, 2.4, 0.06, 'paint_red');
    this.container(29.8, 2.3, 0.02, 'paint_teal', 2.57);
    this.barrier(24.8, -3, 0);
    this.car(35.6, -3.4, 0.1, 'paint_red');
    this.bus(-30, -2.6, -0.05, 'paint_cream');
    this.barrier(-24.6, 3.2, 0.04);
    this.crate(-35, 0, 3.4, 1.35);
    this.crate(-36.5, 0, 3.0, 1.35);
    this.car(-24.8, -3.6, 1.7, 'paint_teal');
    for (const s of [-1, 1]) {
      this.lamp(7.2, s * 28, -Math.PI / 2);
      this.lamp(-7.2, s * 35, Math.PI / 2);
      this.lamp(s * 27, 7.2, Math.PI);
      this.lamp(s * 34, -7.2, 0);
      // street trees, planted once in rows, free since
      this.tree(-7.4, s * 24.6, { h: 8.5, r: 0.2, lean: 0.35 });
      this.tree(7.5, s * 33.4, { h: 9.5, r: 0.24, lean: 0.3 });
      this.tree(s * 23.4, -7.4, { h: 8.5, r: 0.2, lean: 0.35 });
      this.tree(s * 37.4, 7.5, { h: 9, r: 0.23, lean: 0.3 });
    }
    this.vending(8.4, 24.4, -Math.PI / 2);
    this.vending(-8.4, -26, Math.PI / 2);
    this.vending(24, 8.3, Math.PI);
    this.vending(-32, -8.3, 0);
  }

  lane({ sx, sz }) {
    this.crate(sx * 37.6, WALK, sz * 21.2, 1.15);
    this.b('corrugated', sx * 26, WALK, sz * 20.9, 1.8, 1.2, 1.0, { solid: 'metal', bevel: 0.05, masks: [0.6, 0.8, 0] });
    this.b('rust', sx * 26, WALK + 1.2, sz * 20.9, 1.86, 0.08, 1.06, { bevel: 0.03, rz: 0.03 });
    this.ivyTop(sx * 26.3, WALK + 1.3, sz * 20.9, 0.7);
    this.crate(sx * 43.4, WALK, sz * 31, 1.3);
    this.crate(sx * 43.0, WALK, sz * 14.2, 1.3);
    this.crate(sx * 16, WALK, sz * 42.6, 1.3);
    this.barrier(sx * 29, sz * 42.4, Math.PI / 2, WALK);
    this.barrier(sx * 43.2, sz * 24, 0.06, WALK);
    for (let i = 0; i < 3; i++) this.A.addOnce('rust', tubeY(0.07, 9, { radial: 8 }), newTrs(sx * 20.8 + i * 0.2 * sx, WALK, sz * 19.86));
    this.tree(sx * 44.2, sz * 42.6, { h: 9, r: 0.24 });
    this.tree(sx * 21.6, sz * 34.8, { h: 6.5, r: 0.15, lean: 0.3 });
    this.tree(sx * 44.4, sz * 26.8, { h: 7.5, r: 0.18, lean: 0.3 });
  }

  /** What is past the edge: more of the same, going up into the haze. */
  edge() {
    const { A, rng } = this;
    const E = HALF;
    for (const s of [-1, 1]) {
      A.box('concrete', 0, 20, s * (E + 1), E * 2 + 6, 42, 2);
      A.box('concrete', s * (E + 1), 20, 0, 2, 42, E * 2 + 6);
    }
    for (let side = 0; side < 4; side++) {
      const horiz = side < 2;
      const s = side % 2 ? 1 : -1;
      const p = (u, dd) => (horiz ? [u, s * (E + dd)] : [s * (E + dd), u]);
      const face = horiz ? [0, -s] : [-s, 0];
      const put = (t, len, n, depth = 9) => {
        const [x, z] = p(t + len / 2, depth / 2 + 0.05);
        const kind = ['frame', 'brick', 'plaster'][Math.floor(rng.float() * 3)];
        this.ruin(x, z, horiz ? len : depth, horiz ? depth : len, n, kind, { sides: [face], crisp: false, ivy: 0.62, ruinTo: 1.5 + rng.float() * 2.5 });
        // the foot of it, close enough to touch
        const [fx, fz] = p(t + len / 2, 0.02);
        const ry = Math.atan2(face[0], face[1]);
        const bays = Math.max(2, Math.round(len / 3.4));
        for (let i = 0; i < bays; i++) {
          const u = -len / 2 + (len / bays) * (i + 0.5);
          const k = rng.float();
          this.b(k < 0.35 ? 'corrugated' : k < 0.7 ? 'brick' : 'wood', fx + (horiz ? u : 0), 0, fz + (horiz ? 0 : u), len / bays - 0.7, 2.9, 0.2, { ry, bevel: 0.02, masks: [0.5, 0.7, 0] });
          if (k > 0.35 && k < 0.6) this.poster(Math.floor(rng.float() * 8), fx + (horiz ? u : face[0] * 0.13), 1.6, fz + (horiz ? face[1] * 0.13 : u), 1.4, 1.4, ry);
        }
        this.ivy(fx + face[0] * 0.14, 0, fz + face[1] * 0.14, len, 4.5, ry, 0.62);
        this.vines(fx + face[0] * 0.3, 3.4, fz + face[1] * 0.3, len, ry, Math.round(len * this.density), 2);
      };
      let t = -E - 8;
      while (t < -11.5) {
        const len = Math.min(rng.range(8, 13), -9 - t);
        put(t, len, 3 + Math.floor(rng.float() * 5));
        t += len;
      }
      t = 9;
      while (t < E + 8) {
        const len = rng.range(8, 13);
        put(t, len, 3 + Math.floor(rng.float() * 5));
        t += len;
      }
      // Street end: a landslip of masonry, grown over, and the avenue beyond.
      const [hx, hz] = p(0, 4);
      for (let i = 0; i < 46; i++) {
        const u = rng.range(-9, 9);
        const dd = rng.range(0.3, 9);
        const [bx, bz] = p(u, dd);
        const hh = dd * 0.62 * (1 - Math.abs(u) / 26);
        const sc = rng.range(0.8, 2.6);
        if (i % 3) A.put(`rock${i % 3}`, bx, hh * rng.range(0.4, 0.95), bz, rng.float() * 6, sc * 1.7, [0.4, 0.6, 0.1], rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
        else this.q('concrete', bx, hh * 0.7, bz, sc * 1.6, 0.3, sc, rng.float() * 6, rng.range(-0.5, 0.5), rng.range(-0.5, 0.5));
        if (i % 2) this.bush(bx, hh * 0.9 + 0.3, bz, rng.range(0.7, 1.4), 3);
        else this.ivyTop(bx, hh + 0.7, bz, 1.3, rng.float() * 6);
      }
      A.addOnce('earth', new THREE.ConeGeometry(12, 6, 9), newTrs(hx + (horiz ? 0 : s * 4), 1.6, hz + (horiz ? s * 4 : 0), 0.3, horiz ? 1 : 0.7, 1, horiz ? 0.7 : 1), { masks: [0, 0.4, 0] });
      for (const [u, dd, h] of [[-6, 6, 9], [5.5, 8, 11], [0.5, 12, 12]]) {
        const [tx, tz] = p(u, dd);
        this.tree(tx, tz, { y: dd * 0.4, h, r: 0.26, solid: false });
      }
      // The avenue's far walls, plain shapes for the haze to eat.
      for (const u of [-14.5, 14.5]) for (const dd of [17, 33]) {
        const [bx, bz] = p(u + rng.range(-1, 1), dd);
        this.ruin(bx, bz, 13, 13, 7 + Math.floor(rng.float() * 5), 'frame', { sides: [face, horiz ? [-Math.sign(u), 0] : [0, -Math.sign(u)]], crisp: false, ivy: 0.3, ruinTo: 3 });
      }
    }
    this.leaner(-9, -112, 0.24);
  }

  /** The tower that did not quite fall. Seen from everywhere. */
  leaner(x, z, tilt) {
    const { A, rng } = this;
    const m = newTrs(x, -4, z, 0.35, 1, 1, 1, 0.03, -tilt);
    const g = A.cache('unit', () => new THREE.BoxGeometry(1, 1, 1));
    const N = 24;
    const put = (k, lx, ly, lz, sx, sy, sz, rz = 0) => A.add(k, g, m.clone().multiply(newTrs(lx, ly, lz, 0, sx, sy, sz, 0, rz)), { masks: [0.3, 0.6, 0] });
    for (let i = 0; i < N; i++) {
      const y = i * 3.6;
      const gone = Math.max(0, (i - 17) / 7);
      const w = 19 * (1 - gone * 0.55 * rng.range(0.7, 1.3));
      put('concrete', (19 - w) * -0.4, y, 0, w, 0.7, 17 * (1 - gone * 0.3));
      if (i < N - 2) put('hollow', -(19 - w) * 0.3, y + 1.9, 0, w * 0.72, 3.2, 12);
      for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]]) if (rng.float() > gone * 0.8) put('concrete', cx * 8.6, y + 1.9, cz * 7.8, 1, 3.6, 1);
      if (i % 2 && i < 18) for (const s of [-1, 1]) put('concrete_dark', rng.range(-5, 5), y + 1.2, s * 8.1, rng.range(4, 9), 1.5, 0.4, rng.range(-0.05, 0.05));
    }
  }

  /** The elevated line, and the train that is still on it. */
  railway() {
    const { rng } = this;
    const x = -4.6;
    const y = 12.4;
    // The span is broken over the square: two stumps, one hanging.
    for (const [z0, z1, tip] of [[-74, -19.5, 0], [19.5, 74, 0]]) {
      const l = z1 - z0;
      this.b('concrete', x, y, (z0 + z1) / 2, 1.5, 1.1, l, { bevel: 0.08, masks: [0.5, 0.7, 0] });
      for (const s of [-1, 1]) {
        this.b('rust', x + s * 0.55, y + 1.1, (z0 + z1) / 2, 0.12, 0.16, l, { bevel: 0.02 });
        this.vines(x + s * 0.76, y + 0.9, (z0 + z1) / 2, l, Math.PI / 2, Math.round(l * 0.55 * this.density), 4);
      }
      for (let z = z0 + 1; z < z1; z += 1.6) this.q('wood', x, y + 1.08, z, 1.8, 0.09, 0.26, 0, 0, 0);
      const e = tip === 0 && z0 < 0 ? z1 : z0;
      for (let i = 0; i < 9; i++) this.q('rust', x + rng.range(-0.6, 0.6), y + rng.range(0.1, 0.9), e, 0.03, 0.03, rng.range(0.6, 2.2), rng.range(-0.3, 0.3), rng.range(-0.6, 0.3));
      for (let i = 0; i < 12; i++) this.bush(x + rng.range(-0.5, 0.5), y + 1.0, z0 + rng.float() * l, 0.7, 2);
    }
    for (const z of [-40.6, -23.6, 23.6, 40.6]) {
      this.b('concrete', -7.7, 0, z, 0.9, y + 0.1, 0.9, { bevel: 0.12, solid: 'concrete', masks: [0.4, 0.7, 0] });
      this.b('concrete', -6.2, y - 0.6, z, 3.9, 0.6, 0.9, { bevel: 0.1 });
      for (const r of [0, 1.571, 3.1416, 4.712]) this.ivy(-7.7 + Math.sin(r) * 0.46, 0, z + Math.cos(r) * 0.46, 0.8, y, r, 0.72);
    }
    // One carriage left, nose down over the break.
    const car = (z, rx, key) => {
      const m = newTrs(x, y + 2.75, z, 0, 1, 1, 1, rx, 0);
      const at = (k, lx, ly, lz, sx, sy, sz) => this.A.add(k, this.A.cache(`v${sx},${sy},${sz}`, () => chamferBox(sx, sy, sz, 0.06)), m.clone().multiply(newTrs(lx, ly, lz)), { masks: [0.7, 0.8, 0] });
      at(key, 0, -0.75, 0, 2.3, 1.0, 11);
      at(key, 0, 1.15, 0, 2.2, 0.24, 11);
      at('hollow', 0, 0.35, 0, 1.9, 1.5, 10.6);
      for (const s of [-1, 1]) for (let i = 0; i <= 6; i++) at(key, s * 1.1, 0.35, -5.4 + i * 1.8, 0.1, 1.5, 0.3);
      at('rust', 0, -1.4, -3.4, 1.7, 0.5, 1.8);
      at('rust', 0, -1.4, 3.4, 1.7, 0.5, 1.8);
      const v = new THREE.Vector3();
      for (let i = 0; i < 6; i++) {
        v.set(0, 1.3, -4.6 + i * 1.8).applyMatrix4(m);
        this.ivyTop(v.x, v.y, v.z, 1.05, i);
        for (const s of [-1, 1]) this.vines(v.x + s * 1.1, v.y, v.z, 1.8, Math.PI / 2, 2, 2.4);
      }
    };
    car(24.6, 0, 'paint_teal');
    car(-22.2, -0.13, 'paint_cream');
  }

  cables() {
    const { rng, A } = this;
    const span = (a, b, sag, r = 0.03) => {
      A.addOnce('rubber', catenaryTube(a, b, sag, r, { seg: 14, radial: 4 }), newTrs((a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2).multiply(newTrs(-(a[0] + b[0]) / 2, 0, -(a[2] + b[2]) / 2)));
      // every cable is a trellis
      const n = Math.round(9 * this.density) + 2;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const dr = (Math.cosh(1.5) - Math.cosh((t - 0.5) * 3)) / (Math.cosh(1.5) - 1);
        const c = rng.range(0.9, 1.4);
        A.putS(`vine${i % 2}`, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * dr + 0.02, a[2] + (b[2] - a[2]) * t, rng.float() * 6, 1.2, rng.range(0.4, 2.2), 1.2, [c, c, c * 0.8]);
      }
    };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = s * rng.range(23, 35.5);
        span([9, rng.range(6.5, 10), z], [-9, rng.range(6.5, 10), z + rng.range(-2, 2)], rng.range(0.8, 2));
        const x = s * rng.range(22, 34.5);
        span([x, rng.range(6.5, 10), 9], [x + rng.range(-2, 2), rng.range(6.5, 10), -9], rng.range(0.8, 2));
      }
    }
  }

  /** Ferns, flowers, bushes and stones in the open, wherever things grow. */
  undergrowth() {
    const { A, rng } = this;
    const tones = [[1, 1, 0.92], [1, 0.78, 0.16], [0.62, 0.5, 1], [1, 0.95, 0.6], [0.95, 0.5, 0.55]];
    const n = Math.round(4200 * (0.35 + 0.65 * this.density));
    for (let i = 0; i < n; i++) {
      const x = rng.range(-HALF, HALF);
      const z = rng.range(-HALF, HALF);
      const g = growth(x, z);
      const y = groundY(x, z);
      if (g.d < 0.12) {
        if (rng.float() < 0.05 && isOpen(x, z, 0.3) && Math.hypot(x, z) > 8) A.put(`rock${i % 3}`, x, y, z, rng.float() * 6, rng.range(0.12, 0.4), [0.4, 0.5, 0.1]);
        continue;
      }
      const f = noise(x * 0.3 + 9, z * 0.3 + 77);
      if (f > 0.45 && rng.float() < 0.8) {
        const t = tones[Math.floor(noise(x * 0.21 + 50, z * 0.21) * 4.99)];
        const s = Math.min(1.05, g.h * rng.range(0.95, 1.25));
        A.put('flower', x, y, z, rng.float() * 6, Math.max(0.22, s), t, rng.range(-0.12, 0.12), rng.range(-0.12, 0.12));
      } else if (rng.float() < 0.14) A.put('fern', x, y, z, rng.float() * 6, rng.range(0.6, 1.25), [1, 1, 1]);
    }
    for (const [cx, cz, rx, rz] of STANDS) if (rng.float() < 0.5) this.bush(cx + rng.range(-1, 1) * rx, groundY(cx, cz), cz + rng.range(-1, 1) * rz, 0.6, 3, 1.05);
  }
}

const swap = ([x, z], y) => [x, y, z];

export function groundY(x, z) {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (ax < 6.4 || az < 6.4) return 0;
  if (ax < 9.2 && az < 21.8) return 0;
  if (az < 9.2 && ax < 21) return 0;
  return WALK;
}

/** Outdoors and not inside a footprint. Halls count as open ground. */
export function isOpen(x, z, margin = 0.4) {
  if (Math.abs(x) > HALF - margin || Math.abs(z) > HALF - margin) return false;
  for (const f of FOOTPRINTS) {
    if (f.hall) continue;
    if (Math.abs(x - f.x) < f.w / 2 + margin && Math.abs(z - f.z) < f.d / 2 + margin) return false;
  }
  return true;
}
