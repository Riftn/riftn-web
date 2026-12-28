import * as THREE from 'three';
import { chamferBox, polyPrism, tubeY, catenaryTube, newTrs } from './util.js';
import { SIGNS, NEON } from './materials.js';

/**
 * WORLD: the map. "Sector 07", the last city block around an open rift.
 *
 *              N  (the tear hangs in the sky up here)
 *    +---------+-----------+---------+
 *    |  HALL   |  street   |  HALL   |      four towers and a two-level hall
 *    |     T2  |           |  T2     |      in every quarter, a square with
 *    |  T1 +---+-----------+---+ T1  |      the rift gate in the middle, and a
 *    +-----+      SQUARE       +-----+      steel walkway that rings the whole
 *    street        GATE        street       block at roof level
 *    +-----+                   +-----+
 *    |  T1 +---+-----------+---+ T1  |
 *    |     T2  |           |  T2     |
 *    |  HALL   |           |  HALL   |
 *    +---------+-----------+---------+
 *
 * Three ways through every fight: the street, the back lanes through the halls,
 * and the roofs. Units are metres, +x east, +z south, y = 0 at street level.
 */
export const HALF = 46;
export const STREET_W = 9;
export const WALK = 0.14;
export const DECK_Y = 4.5;

const Q = [
  // sx, sz, accent, second accent, facade styles, heights
  { sx: 1, sz: -1, a: 'neon_magenta', b: 'neon_cyan', f1: 'facade_glass', f2: 'facade_grid', h1: 27, h2: 38, hall: 'market' },
  { sx: -1, sz: -1, a: 'neon_cyan', b: 'neon_violet', f1: 'facade_block', f2: 'facade_glass', h1: 33, h2: 24, hall: 'server' },
  { sx: 1, sz: 1, a: 'neon_amber', b: 'neon_magenta', f1: 'facade_grid', f2: 'facade_block', h1: 22, h2: 30, hall: 'garage' },
  { sx: -1, sz: 1, a: 'neon_violet', b: 'neon_lime', f1: 'facade_block', f2: 'facade_grid', h1: 29, h2: 21, hall: 'club' },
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
  [-31, 30, 0, 'club'],
  [31, 31, 0, 'garage'],
  [-31, -31, Math.PI, 'server hall'],
  [43.6, -43, Math.PI * 0.75, 'north east corner'],
  [-43.6, 43, -Math.PI * 0.25, 'south west corner'],
  [22, 6, Math.PI / 2, 'square east'],
  [-22, -6, -Math.PI / 2, 'square west'],
];

/** Pads that throw you onto the roofs. [x, z, vx, vy, vz] */
export const JUMP_PADS = [
  [21.5, -22.6, 5.4, 14.6, -5.2],
  [-21.5, -22.6, -5.4, 14.6, -5.2],
  [21.5, 22.6, 5.4, 14.6, 5.2],
  [-21.5, 22.6, -5.4, 14.6, 5.2],
];
/** The gate in the square. Walk in, come out on one of the hall roofs. */
export const PORTAL = { x: 0, y: 1.0, z: 0, r: 2.7 };
export const PORTAL_EXITS = [
  [31, DECK_Y, -31, Math.PI * 0.75 + Math.PI],
  [-31, DECK_Y, -31, Math.PI * 1.25 + Math.PI],
  [31, DECK_Y, 31, Math.PI * 0.25],
  [-31, DECK_Y, 31, -Math.PI * 0.25],
];
/** Where health and grenades sit. */
export const PICKUPS = [
  [0, 9.5, 'health'],
  [0, -9.5, 'ammo'],
  [31, -34, 'ammo'],
  [-31, 34, 'health'],
  [33, 28.5, 'health'],
  [-33, -28.5, 'ammo'],
];

export class MapBuilder {
  constructor(A, rng) {
    this.A = A;
    this.rng = rng;
    this.lights = [];
    this.blinkers = [];
  }

  // ----------------------------------------------------------- small tools --
  /** A chamfered box that stands on `y`. */
  b(key, x, y, z, sx, sy, sz, o = {}) {
    const bevel = o.bevel ?? Math.min(0.05, Math.min(sx, sy, sz) * 0.12);
    const k = `b${sx.toFixed(3)},${sy.toFixed(3)},${sz.toFixed(3)},${bevel.toFixed(3)}`;
    const g = this.A.cache(k, () => chamferBox(sx, sy, sz, bevel));
    this.A.add(key, g, newTrs(x, y + sy / 2, z, o.ry ?? 0, 1, 1, 1, o.rx ?? 0, o.rz ?? 0), o.masks ? { masks: o.masks } : null);
    if (o.solid) this.A.box(o.solid === true ? this.A.surfaceOf(key) : o.solid, x, y + sy / 2, z, sx, sy, sz, o.ry ?? 0);
    return this;
  }

  /** A plain box, six quads: for neon and other things without edges to light. */
  n(key, x, y, z, sx, sy, sz, ry = 0) {
    const g = this.A.cache('unit', () => new THREE.BoxGeometry(1, 1, 1));
    this.A.add(key, g, newTrs(x, y, z, ry, sx, sy, sz));
    return this;
  }

  /** Light pool. `n` picks the plane it lies on: 'y' ground, 'x' or 'z' wall. */
  glow(key, x, y, z, w, h, strength = 0.35, n = 'y', ry = 0) {
    const c = Array.isArray(key) ? key : NEON[key];
    const g = this.A.cache('glowq', () => new THREE.PlaneGeometry(1, 1));
    const m =
      n === 'y'
        ? newTrs(x, y, z, 0, w, h, 1, -Math.PI / 2, 0)
        : newTrs(x, y, z, ry, w, h, 1);
    this.A.add('glow', g, m, { masks: [c[0] * strength, c[1] * strength, c[2] * strength] });
    return this;
  }

  /** The long smear a light leaves in wet asphalt, stretched toward `z` or `x`. */
  smear(key, x, z, along, len, width, strength = 0.3) {
    const y = this.groundY(x, z) + 0.022;
    if (along === 'x') this.glow(key, x, y, z, len, width, strength);
    else this.glow(key, x, y, z, width, len, strength);
  }

  groundY(x, z) {
    return groundY(x, z);
  }

  /** A sign from the atlas on a box, facing `ry`. */
  sign(kind, i, x, y, z, w, h, ry, two = false) {
    const uv = kind === 'h' ? SIGNS.h(i) : SIGNS.v(i);
    const col = kind === 'h' ? SIGNS.hColor(i) : SIGNS.vColor(i);
    const g = new THREE.PlaneGeometry(w, h);
    const a = g.getAttribute('uv');
    for (let k = 0; k < 4; k++) a.setXY(k, a.getX(k) ? uv[2] : uv[0], a.getY(k) ? uv[3] : uv[1]);
    const d = two ? 0.13 : 0.09;
    this.b('panel_dark', x, y - h / 2 - 0.05, z, w + 0.12, h + 0.1, d * 2 - 0.02, { ry });
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    this.A.add('signs', g, newTrs(x + nx * d, y, z + nz * d, ry));
    if (two) this.A.add('signs', g, newTrs(x - nx * d, y, z - nz * d, ry + Math.PI));
    g.dispose();
    return [col.r, col.g, col.b];
  }

  /** Four window walls with the drawn storeys lined up to whole metres. */
  skin(key, x, y, z, w, h, d) {
    const off = Math.floor(this.rng.float() * 40) / 4;
    const side = (cx, cz, len, ry) => {
      const g = new THREE.PlaneGeometry(len, h);
      const uv = g.getAttribute('uv');
      const bays = Math.max(1, Math.round(len / 2.35)) / 4;
      const rows = Math.max(1, Math.round(h / 2.95)) / 4;
      for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) * bays + off, uv.getY(k) * rows + off * 3);
      this.A.add(key, g, newTrs(cx, y + h / 2, cz, ry));
      g.dispose();
    };
    side(x, z + d / 2, w, 0);
    side(x, z - d / 2, w, Math.PI);
    side(x + w / 2, z, d, Math.PI / 2);
    side(x - w / 2, z, d, -Math.PI / 2);
  }

  light(color, x, y, z, intensity, range, priority = 2, tag = null) {
    const l = new THREE.PointLight(new THREE.Color(...color), intensity, range, 2);
    l.position.set(x, y, z);
    l.castShadow = false;
    this.lights.push({ light: l, range, priority, tag });
    return l;
  }

  // ----------------------------------------------------------------- build --
  build() {
    this.ground();
    this.gate();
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
    this.rail();
    this.cables();
  }

  ground() {
    const A = this.A;
    const S = HALF + 20;
    // One subdivided sheet: enough vertices for grime to vary along the road.
    const g = new THREE.PlaneGeometry(S * 2, S * 2, 44, 44);
    g.rotateX(-Math.PI / 2);
    A.add('road', g, null, {
      paint: (x, y, z, nx, ny, nz, o) => {
        o[1] = 0.25 + 0.3 * Math.abs(Math.sin(x * 0.7) * Math.cos(z * 0.9));
      },
    });
    g.dispose();
    A.box('concrete', 0, -0.5, 0, S * 2, 1, S * 2);

    // Pavements round every block, with a steel kerb.
    const pave = (x0, z0, x1, z1) => {
      const w = Math.abs(x1 - x0);
      const d = Math.abs(z1 - z0);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const nx = Math.max(1, Math.round(w / 3));
      const nz = Math.max(1, Math.round(d / 3));
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < nz; j++) {
          this.b('pave', cx - w / 2 + (w / nx) * (i + 0.5), 0, cz - d / 2 + (d / nz) * (j + 0.5), w / nx, WALK, d / nz, {
            bevel: 0.012,
            masks: [0.3, 0.2 + this.rng.float() * 0.5, 0],
          });
        }
      }
      A.box('concrete', cx, WALK / 2, cz, w, WALK, d);
    };
    for (const { sx, sz } of Q) {
      pave(sx * 21, sz * 6.4, sx * HALF, sz * 9.2); // along the east and west street
      pave(sx * 6.4, sz * 21.8, sx * 9.2, sz * HALF); // along the north and south street
      pave(sx * 9.2, sz * 9.2, sx * 21, sz * 21.8); // corner of the square
      pave(sx * 9.2, sz * 20, sx * 39.4, sz * 25); // back lane, across
      pave(sx * 20, sz * 25, sx * 23, sz * 37); // back lane, down
      pave(sx * 39.4, sz * 9.2, sx * HALF, sz * HALF); // outer strip
      pave(sx * 9.2, sz * 36, sx * 39.4, sz * HALF);
    }

    // Painted lanes: worn, and lit from below at the crossings.
    for (let z = -44; z <= 44; z += 4) {
      if (Math.abs(z) < 12) continue;
      this.b('panel_white', 0, -0.016, z, 0.16, 0.02, 1.9, { bevel: 0.002, masks: [0.9, 0.6, 0] });
      this.b('panel_white', z, -0.016, 0, 1.9, 0.02, 0.16, { bevel: 0.002, masks: [0.9, 0.6, 0] });
    }
    for (const s of [-1, 1]) {
      for (let k = -4; k <= 4; k++) {
        this.b('panel_white', k * 1.25, -0.016, s * 23.5, 0.62, 0.02, 2.6, { bevel: 0.002, masks: [0.8, 0.5, 0] });
        this.b('panel_white', s * 23.5, -0.016, k * 1.25, 2.6, 0.02, 0.62, { bevel: 0.002, masks: [0.8, 0.5, 0] });
      }
    }
  }

  // --------------------------------------------------------------- the gate --
  gate() {
    const A = this.A;
    const oct = (r) => Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      return [Math.cos(a) * r, -Math.sin(a) * r];
    });
    // Two octagonal steps with light between them.
    A.addOnce('panel_dark', polyPrism(oct(7.4), 0.42, { bevel: 0.05 }), null);
    A.addOnce('pave', polyPrism(oct(6.7), 0.36, { bevel: 0.05 }), newTrs(0, 0.6, 0));
    A.addOnce('neon_cyan', polyPrism(oct(6.62), 0.06), newTrs(0, 0.5, 0));
    A.addOnce('neon_cyan', polyPrism(oct(7.56), 0.05), newTrs(0, 0.03, 0));
    // A flat octagon for the feet, ramps on the four street sides.
    const solid = polyPrism(oct(7.0), 1.0);
    A.collideGeo('concrete', solid);
    solid.dispose();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const m = newTrs(Math.sin(a) * 7.95, 0, Math.cos(a) * 7.95, a);
      const ramp = polyPrism([[-1.75, 0], [1.75, 0], [1.75, 1.02]], 4.2, { bevel: 0.02 });
      // prism runs up +y; lay it down so its length spans the ramp's width
      ramp.rotateX(Math.PI / 2);
      ramp.rotateY(Math.PI / 2);
      ramp.computeBoundingBox();
      const c = ramp.boundingBox.getCenter(new THREE.Vector3());
      ramp.translate(-c.x, -ramp.boundingBox.min.y, -c.z);
      // the high side has to face the gate
      const p = ramp.getAttribute('position');
      let hi = 0;
      for (let k = 0; k < p.count; k++) if (p.getY(k) > 0.9) hi = p.getZ(k);
      if (hi > 0) ramp.rotateY(Math.PI);
      A.add('panel', ramp, m);
      A.collideGeo('metal', ramp, m);
      ramp.dispose();
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      for (const s of [-1, 1]) {
        this.n('neon_amber', sx * 9.75 + cz * s * 2.0, 0.05, cz * 9.75 - sx * s * 2.0, 0.12, 0.05, 0.12);
      }
      this.glow('neon_cyan', sx * 9.6, 0.02, cz * 9.6, 9, 9, 0.2);
    }

    // The ring: twelve armoured segments round a live surface.
    const R = 3.35;
    const cy = 1.0 + R + 0.25;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const x = Math.cos(a) * R;
      const y = cy + Math.sin(a) * R;
      const key = i % 2 ? 'panel_white' : 'panel_dark';
      const g = A.cache(`ring${key}`, () => chamferBox(0.72, 1.42, 1.15, 0.09));
      A.add(key, g, newTrs(x, y, 0, 0, 1, 1, 1, 0, a));
      if (i % 2) {
        const c = A.cache('ringled', () => new THREE.BoxGeometry(0.12, 0.9, 1.22));
        A.add('neon_magenta', c, newTrs(Math.cos(a) * (R + 0.22), cy + Math.sin(a) * (R + 0.22), 0, 0, 1, 1, 1, 0, a));
      } else {
        const c = A.cache('ringrib', () => chamferBox(0.34, 0.5, 1.36, 0.05));
        A.add('steel', c, newTrs(Math.cos(a) * (R + 0.36), cy + Math.sin(a) * (R + 0.36), 0, 0, 1, 1, 1, 0, a));
      }
    }
    A.addOnce('neon_white', new THREE.TorusGeometry(R - 0.42, 0.05, 6, 56), newTrs(0, cy, 0));
    A.addOnce('portal', new THREE.CircleGeometry(R - 0.42, 48), newTrs(0, cy, 0));
    // Collision for the ring is its two flanks: you walk through the middle.
    for (const s of [-1, 1]) {
      A.box('metal', s * (R + 0.05), 2.6, 0, 1.1, 3.4, 1.3);
      this.b('panel_dark', s * 4.55, 1.0, 0, 1.5, 2.3, 1.9, { bevel: 0.16, solid: 'metal' });
      this.b('panel_orange', s * 4.55, 3.3, 0, 1.1, 0.5, 1.4, { bevel: 0.1 });
      this.n('neon_amber', s * 4.55, 2.2, 0.97, 0.9, 0.08, 0.03);
      this.n('neon_amber', s * 4.55, 2.2, -0.97, 0.9, 0.08, 0.03);
      for (const t of [-1, 1]) {
        A.addOnce('rubber', catenaryTube([s * 5.2, 2.9, t * 0.5], [s * 7.0, 0.7, t * 2.2], 0.5, 0.07), null);
      }
    }
    A.box('metal', 0, cy + R + 0.2, 0, 5.4, 1.3, 1.3);
    this.light([0.3, 0.85, 1], 0, 3.6, 0, 60, 22, 9, 'gate');
    this.glow('neon_cyan', 0, 1.02, 3.4, 9, 7, 0.5);
    this.glow('neon_cyan', 0, 1.02, -3.4, 9, 7, 0.5);
    this.gateY = cy;
  }

  // ----------------------------------------------------------------- towers --
  tower(q, k) {
    const A = this.A;
    const rng = this.rng;
    const f = FOOTPRINTS[Q.indexOf(q) * 3 + k];
    const { x, z, w, d } = f;
    const H = k ? q.h2 : q.h1;
    const style = k ? q.f2 : q.f1;
    const accent = k ? q.b : q.a;
    const base = 4.6;

    A.box('concrete', x, H / 2, z, w, H, d);
    this.b('wall_dark', x, 0, z, w - 0.7, base, d - 0.7, { bevel: 0.03 });
    // Ground floor: posts every bay, and something behind each one.
    const sides = [
      [0, 1, w, d], // +z
      [0, -1, w, d],
      [1, 0, d, w],
      [-1, 0, d, w],
    ];
    for (const [nx, nz, len, dep] of sides) {
      const ry = Math.atan2(nx, nz);
      const bays = Math.round(len / 3.6);
      const bw = len / bays;
      const off = dep / 2;
      const tx = nz; // tangent
      const tz = -nx;
      const onStreet = k ? nx === -q.sx || nz === -q.sz : nz === -q.sz || nx === -q.sx;
      for (let i = 0; i <= bays; i++) {
        const t = -len / 2 + i * bw;
        this.b('wall', x + tx * t + nx * (off - 0.18), 0, z + tz * t + nz * (off - 0.18), 0.5, base, 0.5, { ry, bevel: 0.05, masks: [0.4, 0.3, 0] });
      }
      for (let i = 0; i < bays; i++) {
        const t = -len / 2 + (i + 0.5) * bw;
        const px = x + tx * t;
        const pz = z + tz * t;
        const at = (o) => [px + nx * (off + o), pz + nz * (off + o)];
        const roll = rng.float();
        const iw = bw - 0.5;
        if (onStreet && roll < 0.5) {
          // Lit shop behind glass.
          const shop = Math.floor(rng.float() * 4);
          const g = new THREE.PlaneGeometry(iw, 2.7);
          const uv = g.getAttribute('uv');
          for (let v = 0; v < 4; v++) uv.setXY(v, ((shop % 2) + uv.getX(v)) * 0.5, (1 - Math.floor(shop / 2) + uv.getY(v)) * 0.5);
          const [sx, sz] = at(-0.3);
          A.add('shops', g, newTrs(sx, 0.55 + 1.35, sz, ry));
          g.dispose();
          this.b('panel_dark', ...three(at(-0.2), 0.14), iw, 0.42, 0.2, { ry });
          this.b('steel', ...three(at(-0.22), 3.25), iw, 0.08, 0.14, { ry, bevel: 0.01 });
          this.b('steel', ...three(at(-0.24), 0.55), 0.06, 2.7, 0.1, { ry, bevel: 0.01 });
          const col = [[1, 0.5, 0.22], [0.45, 0.25, 1], [0.35, 0.8, 1], [1, 0.25, 0.5]][shop];
          const [gx, gz] = at(1.5);
          this.glow(col, gx, WALK + 0.012, gz, nx ? 4.6 : iw + 2.4, nx ? iw + 2.4 : 4.6, 0.34);
          const n = Math.floor(rng.float() * SIGNS.H);
          const [hx, hz] = at(0.12);
          const c = this.sign('h', n, hx, 3.92, hz, Math.min(iw, 3.1), Math.min(iw, 3.1) / 4, ry);
          const [rx, rz] = at(4.2);
          this.smear(c, rx, rz, nx ? 'x' : 'z', 8, 2.6, 0.22);
        } else if (roll < 0.78) {
          // Roller shutter.
          const [sx, sz] = at(-0.24);
          this.b('corrugated', sx, 0.1, sz, iw, 3.1, 0.12, { ry, bevel: 0.01, masks: [0.4, 0.6, 0.1] });
          this.b('panel_dark', ...three(at(-0.16), 3.2), iw, 0.42, 0.36, { ry });
          if (rng.float() < 0.5) {
            this.n(accent, ...mid(at(0.03), 3.24), iw * 0.86, 0.045, 0.03, ry);
            const [gx, gz] = at(0.9);
            this.glow(accent, gx, WALK + 0.012, gz, nx ? 3 : iw + 1, nx ? iw + 1 : 3, 0.16);
          }
        } else {
          // Service bay: door, vents, a lamp.
          this.b('panel', ...three(at(-0.26), 0.05), iw, 3.5, 0.16, { ry, bevel: 0.02 });
          this.b('panel_orange', px + nx * (off - 0.15) - tx * iw * 0.24, 0.12, pz + nz * (off - 0.15) - tz * iw * 0.24, 1.05, 2.2, 0.08, { ry, bevel: 0.02 });
          for (let v = 0; v < 5; v++) this.b('steel', px + nx * (off - 0.13) + tx * iw * 0.23, 0.9 + v * 0.2, pz + nz * (off - 0.13) + tz * iw * 0.23, 1.0, 0.05, 0.1, { ry, bevel: 0.01 });
          this.n('neon_white', px + nx * (off - 0.05) - tx * iw * 0.24, 2.55, pz + nz * (off - 0.05) - tz * iw * 0.24, 0.5, 0.07, 0.06, ry);
          const [gx, gz] = at(0.8);
          this.glow('neon_white', gx, WALK + 0.012, gz, 2.8, 2.8, 0.13);
        }
      }
      // Canopy with a tube under its lip.
      this.b('panel_dark', x + nx * (off + 0.28), base - 0.24, z + nz * (off + 0.28), len + 0.9, 0.26, 0.95, { ry });
      this.n(accent, x + nx * (off + 0.72), base - 0.27, z + nz * (off + 0.72), len + 0.6, 0.09, 0.07, ry);
      this.glow(accent, x + nx * (off + 1.9), WALK + 0.013, z + nz * (off + 1.9), nx ? 5 : len + 3, nx ? len + 3 : 5, 0.12);
    }

    // Shaft: a lower block, a setback, an upper block.
    const cut = base + Math.round((H - base) * (0.55 + 0.12 * rng.float()) / 3.4) * 3.4;
    this.skin(style, x, base, z, w - 0.5, cut - base, d - 0.5);
    this.b('panel_dark', x, cut, z, w + 0.1, 0.45, d + 0.1);
    this.n(accent, x, cut + 0.18, z, w + 0.2, 0.14, d + 0.2);
    const uw = w - 3;
    const ud = d - 3;
    this.skin(style === 'facade_block' ? 'facade_glass' : style, x, cut + 0.45, z, uw, H - cut, ud);
    this.b('panel_dark', x, H + 0.45, z, uw + 0.4, 0.7, ud + 0.4);
    this.n(k ? q.a : q.b, x, H + 1.0, z, uw + 0.5, 0.2, ud + 0.5);
    // Corner fins carry the eye up.
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        this.b('panel_dark', x + cx * (w / 2 - 0.25), base, z + cz * (d / 2 - 0.25), 0.55, cut - base, 0.55, { bevel: 0.08 });
      }
    }
    const fx = x - q.sx * (w / 2 + 0.02);
    const fz = z - q.sz * (d / 2 + 0.02);
    this.n(accent, fx, (base + cut) / 2, fz, 0.16, cut - base - 1.6, 0.16);
    this.n(accent, x - q.sx * (uw / 2 + 0.02), (cut + H) / 2 + 0.4, z - q.sz * (ud / 2 + 0.02), 0.14, H - cut - 1, 0.14);

    // Blade sign on the corner that faces the square.
    const vs = Math.floor(rng.float() * SIGNS.V);
    const sh = 6.4;
    if (k) {
      const c = this.sign('v', vs, x - q.sx * (w / 2 + 1.0), 10.2, z - q.sz * (d / 2 - 1.2), 1.7, sh, 0, true);
      this.b('steel', x - q.sx * (w / 2 + 0.2), 9.2, z - q.sz * (d / 2 - 1.2), 1.0, 0.1, 0.1);
      this.b('steel', x - q.sx * (w / 2 + 0.2), 12.4, z - q.sz * (d / 2 - 1.2), 1.0, 0.1, 0.1);
      this.smear(c, x - q.sx * (w / 2 + 3.4), z - q.sz * (d / 2 - 1.2), 'z', 13, 3.2, 0.34);
      this.glow(c, x - q.sx * (w / 2 - 0.2), 10.2, z - q.sz * (d / 2 - 1.2) , 9, 11, 0.13, 'x', -q.sx * Math.PI / 2);
    } else {
      const c = this.sign('v', vs, x - q.sx * (w / 2 - 1.2), 10.0, z - q.sz * (d / 2 + 1.0), 1.7, sh, Math.PI / 2, true);
      this.b('steel', x - q.sx * (w / 2 - 1.2), 9.2, z - q.sz * (d / 2 + 0.2), 0.1, 0.1, 1.0);
      this.smear(c, x - q.sx * (w / 2 - 1.2), z - q.sz * (d / 2 + 3.4), 'x', 13, 3.2, 0.34);
    }
    // A billboard on two of the towers that look over the square.
    if (k === 0 && (q.sx * q.sz > 0 || q.sx > 0)) this.billboard(x - q.sx * (w / 2 + 0.35), 11.6, z, 8.2, 8.2, -q.sx * Math.PI / 2, q.sx > 0 ? 0 : 1);
    if (k === 1 && q.sx * q.sz < 0) this.billboard(x, 13.4, z - q.sz * (d / 2 + 0.35), 8, 8, q.sz > 0 ? Math.PI : 0, 2);

    // Roof clutter and a mast with a warning light.
    const top = H + 1.1;
    this.b('panel', x + 1, top, z - 1, 3, 1.6, 2.2);
    this.b('steel', x - uw * 0.25, top, z + ud * 0.2, 1.2, 2.4, 1.2);
    this.b('steel', x, top, z, 0.16, 8, 0.16);
    this.n('neon_red', x, top + 8.1, z, 0.28, 0.28, 0.28);
    for (let i = 0; i < 4; i++) {
      const s = rng.float() < 0.5 ? -1 : 1;
      this.b('panel_white', x + s * (w / 2 - 0.1), base + 1.6 + i * 3.4, z + rng.range(-d / 2 + 1.5, d / 2 - 1.5), 0.55, 0.62, 0.95, { bevel: 0.04, masks: [0.4, 0.8, 0] });
    }
  }

  billboard(x, y, z, w, h, ry, idx) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < 4; k++) uv.setX(k, uv.getX(k) * 0.999 + idx);
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    this.b('panel_dark', x, y - h / 2 - 0.2, z, w + 0.5, h + 0.4, 0.5, { ry, bevel: 0.08 });
    this.A.add('screen', g, newTrs(x + nx * 0.27, y, z + nz * 0.27, ry));
    g.dispose();
    const c = [[0.1, 0.5, 0.7], [0.9, 0.15, 0.4], [0.45, 0.8, 0.12]][idx];
    this.smear(c, x + nx * 7, z + nz * 7, nx ? 'x' : 'z', 15, 9, 0.42);
  }

  // ------------------------------------------------------------------ halls --
  /** One storey you can fight through, with a roof you can fight on. */
  hall(q) {
    const A = this.A;
    const rng = this.rng;
    const f = FOOTPRINTS[Q.indexOf(q) * 3 + 2];
    const { x, z, w, d } = f;
    const { sx, sz } = q;
    const H = DECK_Y - 0.3;
    const T = 0.4;
    // Walls, listed as solid runs so every opening is a real gap. Openings:
    // two on the lane (3 m), one on each short side, one wide on the back.
    const wall = (cx, cz, lx, lz, y0 = 0, h = H) => {
      this.b('wall', cx, y0, cz, lx, h, lz, { bevel: 0.03, masks: [0.25, 0.35, 0] });
      A.box('concrete', cx, y0 + h / 2, cz, lx, h, lz);
    };
    const row = (zz, holes) => {
      // holes: [centre, width, sill, head] along x, relative to the hall
      let from = -w / 2;
      for (const [c, ww, sill, head] of [...holes, [w / 2 + 50, 100, 0, 0]].sort((a, b) => a[0] - b[0])) {
        const a = Math.min(c - ww / 2, w / 2);
        if (a > from) wall(x + (from + a) / 2, zz, a - from, T);
        if (ww < 99) {
          if (sill > 0) wall(x + c, zz, ww, T, 0, sill);
          wall(x + c, zz, ww, T, head, H - head);
          this.n(q.a, x + c, head - 0.03, zz, ww, 0.05, T + 0.06);
          this.glow(q.a, x + c, WALK + 0.013, zz, ww + 2.4, 4.4, 0.24);
        }
        from = c + ww / 2;
      }
    };
    const col = (xx, holes) => {
      let from = -d / 2;
      for (const [c, ww, sill, head] of [...holes, [d / 2 + 50, 100, 0, 0]].sort((a, b) => a[0] - b[0])) {
        const a = Math.min(c - ww / 2, d / 2);
        if (a > from) wall(xx, z + (from + a) / 2, T, a - from);
        if (ww < 99) {
          if (sill > 0) wall(xx, z + c, T, ww, 0, sill);
          wall(xx, z + c, T, ww, head, H - head);
          this.n(q.b, xx, head - 0.03, z + c, T + 0.06, 0.05, ww);
          this.glow(q.b, xx, WALK + 0.013, z + c, 4.4, ww + 2.4, 0.22);
        }
        from = c + ww / 2;
      }
    };
    const inner = -sz * (d / 2 - T / 2);
    const outer = sz * (d / 2 - T / 2);
    row(z + inner, [[-sx * 5, 2.8, 0, 2.9], [sx * 1.2, 3.6, 1.05, 2.7]]);
    row(z + outer, [[-sx * 1, 4.4, 0, 3.0], [sx * 5.4, 2.2, 1.05, 2.6]]);
    col(x - sx * (w / 2 - T / 2), [[sz * 1.0, 2.8, 0, 2.9]]);
    col(x + sx * (w / 2 - T / 2), [[-sz * 1.6, 2.8, 0, 2.9]]);

    // Floor and roof deck. The deck is steel, which is also how the soldiers'
    // map knows to look underneath it for the floor.
    this.b('pave', x, 0, z, w - 0.2, WALK, d - 0.2, { bevel: 0.01, masks: [0.4, 0.4, 0], solid: 'concrete' });
    this.b('panel_dark', x, H, z, w + 0.5, 0.3, d + 0.5, { bevel: 0.04 });
    A.box('metal', x, H + 0.15, z, w + 0.5, 0.3, d + 0.5);
    this.b('panel', x, H + 0.26, z, w - 0.2, 0.05, d - 0.2, { bevel: 0.01 });
    for (const s of [-1, 1]) {
      this.n(q.a, x, H + 0.12, z + s * (d / 2 + 0.27), w + 0.3, 0.06, 0.04);
      this.n(q.a, x + s * (w / 2 + 0.27), H + 0.12, z, 0.04, 0.06, d + 0.3);
    }
    // Inside: strip lights, pillars, and cover that suits the place.
    for (const t of [-4.4, 0, 4.4]) {
      this.n(t ? 'neon_white' : q.a, x + t, H - 0.06, z, 0.14, 0.06, 7);
      this.b('steel', x + t, H - 0.05, z, 0.34, 0.06, 7.3, { bevel: 0.01 });
      this.glow(t ? 'neon_white' : q.a, x + t, WALK + 0.012, z, 5, 10, t ? 0.2 : 0.3);
    }
    for (const px of [-3.2, 3.2]) this.b('wall_dark', x + px, 0, z, 0.6, H, 0.6, { solid: 'concrete' });
    const c = NEON[q.a];
    this.light([0.55 + c[0] * 0.45, 0.55 + c[1] * 0.45, 0.55 + c[2] * 0.45], x, 3.3, z, 26, 15, 4);

    if (q.hall === 'market') {
      for (let i = 0; i < 3; i++) this.stall(x - 5 + i * 5, z + 1.6 * (i % 2 ? 1 : -1), i);
    } else if (q.hall === 'server') {
      for (let i = 0; i < 5; i++) {
        if (i === 2) continue;
        this.rack(x - 5.4 + i * 2.7, z - 2.6);
        this.rack(x - 5.4 + i * 2.7, z + 2.8);
      }
    } else if (q.hall === 'garage') {
      this.car(x - 1, z + 0.4, 0.35, 'panel_orange', 'neon_amber');
      this.crate(x + 5.4, WALK, z - 2.2, 1.3);
      this.crate(x + 5.2, WALK, z - 0.7, 1.05);
      this.crate(x - 6, WALK, z + 3.6, 1.25);
    } else {
      this.b('panel_dark', x, 0, z + 2.7, 8, 1.1, 0.9, { solid: 'metal', bevel: 0.06 });
      this.n('neon_violet', x, 1.12, z + 2.24, 7.9, 0.05, 0.03);
      this.n('neon_lime', x, 0.24, z + 2.24, 7.9, 0.05, 0.03);
      for (const [px, pz] of [[-5, -2.8], [5, -2.6], [0.4, -2.2]]) this.b('panel', x + px, 0, z + pz, 1.7, 1.0, 1.7, { solid: 'metal', bevel: 0.1 });
      this.glow('neon_violet', x, 2.2, z + 4.9 * 1, 10, 4, 0.4, 'z', Math.PI);
    }

    // Roof: parapets with gaps for the stair, the walkways and the pads.
    const par = (cx, cz, lx, lz) => {
      this.b('panel', cx, DECK_Y, cz, lx, 0.95, lz, { bevel: 0.05, solid: 'metal' });
      this.n(q.b, cx, DECK_Y + 0.98, cz, Math.max(lx - 0.1, 0.05), 0.04, Math.max(lz - 0.1, 0.05));
    };
    par(x - sx * 6.4, z - sz * 5.9, 2.8, 0.25);
    par(x + sx * 4.4, z - sz * 5.9, 6.2, 0.25);
    par(x - sx * 7.9, z + sz * 3.6, 0.25, 4.0);
    par(x + sx * 7.9, z - sz * 3.4, 0.25, 4.6);
    this.vent(x - sx * 2.6, DECK_Y, z + sz * 1.4);
    this.vent(x + sx * 3.4, DECK_Y, z - sz * 1.2);
    this.crate(x + sx * 5.6, DECK_Y, z + sz * 3.2, 1.2);

    // Stair up from the lane, hugging the inner wall.
    this.stairs(x + sx * 8.0, z - sz * 7.05, -sx, 9.2, 1.9, DECK_Y);
    this.sign('h', { market: 1, server: 6, garage: 8, club: 9 }[q.hall], x + sx * 0.6, 3.55, z - sz * (d / 2 + 0.12), 4.4, 1.1, sz > 0 ? Math.PI : 0);
    this.smear(q.a, x, z - sz * (d / 2 + 2), 'x', 9, 4, 0.2);
    // Back wall dressing.
    for (let i = 0; i < 3; i++) this.b('steel', x + rng.range(-7, 7), 3.2, z + sz * (d / 2 + 0.15), 1.1, 0.7, 0.35, { bevel: 0.04 });
  }

  /** Straight flight along x. (x,z) is the foot, `dir` the way it climbs. */
  stairs(x, z, dir, run, width, rise) {
    const n = Math.round(rise / 0.18);
    const g = this.A.cache(`step${width}`, () => chamferBox(run / n + 0.03, 0.07, width, 0.01));
    for (let i = 0; i < n; i++) {
      const px = x + dir * (i + 0.5) * (run / n);
      const py = ((i + 1) * rise) / n - 0.035;
      this.A.add('steel', g, newTrs(px, py, z), { masks: [0.7, 0.3, 0] });
      if (i % 4 === 0) this.n('neon_white', px - dir * run / n / 2, py - 0.02, z, 0.02, 0.03, width * 0.92);
    }
    const len = Math.hypot(run, rise);
    const a = Math.atan2(rise, run) * dir;
    for (const s of [-1, 1]) {
      this.b('panel_dark', x + (dir * run) / 2, rise / 2 - 0.35, z + s * (width / 2 + 0.05), len, 0.34, 0.09, { rz: a, bevel: 0.02 });
      this.b('steel', x + (dir * run) / 2, rise / 2 + 0.72, z + s * (width / 2 + 0.05), len, 0.06, 0.06, { rz: a, bevel: 0.01 });
      for (let i = 0; i <= 4; i++) this.b('steel', x + dir * (i / 4) * run, (i / 4) * rise, z + s * (width / 2 + 0.05), 0.05, 0.9, 0.05, { bevel: 0.008 });
    }
    const ramp = new THREE.BufferGeometry();
    const hw = width / 2;
    const X = dir * run;
    ramp.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -hw, X, rise, -hw, X, rise, hw, 0, 0, hw, X, 0, -hw, X, 0, hw], 3));
    ramp.setIndex(dir > 0 ? [0, 2, 1, 0, 3, 2, 0, 1, 4, 3, 5, 2, 1, 2, 5, 1, 5, 4] : [0, 1, 2, 0, 2, 3, 0, 4, 1, 3, 2, 5, 1, 5, 2, 1, 4, 5]);
    this.A.collideGeo('metal', ramp, newTrs(x, 0, z));
    ramp.dispose();
  }

  /** The steel ring at roof level that joins the four halls. */
  walkway() {
    const A = this.A;
    const Y = DECK_Y;
    const W = 2.4;
    const run = (alongX, c, from, to) => {
      const len = to - from;
      const m = (from + to) / 2;
      const p = (t, y) => (alongX ? [t, y, c] : [c, y, t]);
      const s = (l, h, w) => (alongX ? [l, h, w] : [w, h, l]);
      const seg = Math.round(len / 3);
      for (let i = 0; i < seg; i++) this.b(i % 2 ? 'panel' : 'panel_dark', ...p(from + (len / seg) * (i + 0.5), Y - 0.14), ...s(len / seg, 0.14, W), { bevel: 0.015 });
      A.box('metal', ...p(m, Y - 0.07), ...s(len, 0.14, W));
      for (const e of [-1, 1]) {
        const q = (t, y) => (alongX ? [t, y, c + e * (W / 2 + 0.03)] : [c + e * (W / 2 + 0.03), y, t]);
        this.b('panel_dark', ...q(m, Y - 0.42), ...s(len, 0.36, 0.14), { bevel: 0.02 });
        this.n(e > 0 ? 'neon_cyan' : 'neon_magenta', ...q(m, Y - 0.24), ...s(len, 0.05, 0.17));
        this.b('steel', ...q(m, Y + 0.98), ...s(len, 0.06, 0.06), { bevel: 0.01 });
        this.b('steel', ...q(m, Y + 0.5), ...s(len, 0.035, 0.035), { bevel: 0.006 });
        for (let t = from; t <= to + 0.01; t += len / Math.round(len / 2.4)) this.b('steel', ...q(t, Y), 0.06, 1.0, 0.06, { bevel: 0.01 });
        // Rail: low glass you can shoot over and fall across.
        A.box('metal', ...q(m, Y + 0.5), ...s(len, 1.0, 0.06));
      }
      for (let t = from + 4; t < to; t += 9) {
        if (Math.abs(t) < 6) continue;
        const [px, , pz] = p(t, 0);
        this.b('wall_dark', px, 0, pz, 0.7, Y - 0.4, 0.7, { solid: 'concrete', bevel: 0.08 });
        this.n('neon_amber', px, 1.4, pz, 0.74, 0.06, 0.74);
      }
    };
    // North and south runs sit just behind the halls, east and west outside them.
    for (const s of [-1, 1]) {
      run(true, s * 38.45, -22.6, 22.6);
      run(false, s * 40.45, -24.6, 24.6);
      for (const t of [-1, 1]) {
        // stubs that join the ring to each hall roof
        this.b('panel', t * 23.7, Y - 0.14, s * 38.45, 2.4, 0.14, 2.4, { bevel: 0.015, solid: 'metal' });
        this.b('panel', s * 40.45, Y - 0.14, t * 25.6, 2.4, 0.14, 2.2, { bevel: 0.015, solid: 'metal' });
      }
      this.glow('neon_cyan', 0, 0.024, s * 38.45, 20, 6, 0.16);
      this.glow('neon_magenta', s * 40.45, 0.024, 0, 6, 20, 0.16);
    }
    for (const s of [-1, 1]) {
      this.sign('h', s > 0 ? 0 : 11, 0, Y - 1.05, s * 37.1, 5.6, 1.4, s > 0 ? Math.PI : 0);
      this.sign('h', s > 0 ? 4 : 6, s * 39.1, Y - 1.05, 0, 5.6, 1.4, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  }

  // ------------------------------------------------------------------ props --
  crate(x, y, z, s = 1.2, ry = null, key = null) {
    const rng = this.rng;
    const r = ry ?? rng.range(-0.25, 0.25);
    const k = key ?? ['panel', 'panel_orange', 'panel_teal', 'panel_white'][Math.floor(rng.float() * 4)];
    this.b(k, x, y, z, s, s, s, { ry: r, bevel: 0.09 * s, solid: 'metal', masks: [0.6, 0.3, 0] });
    // Raised frame, recessed plate and a status light.
    for (const [a, b] of [[1, 0], [0, 1]]) {
      this.b('panel_dark', x, y + s * 0.2, z, s * (a ? 1.03 : 0.62), s * 0.6, s * (b ? 1.03 : 0.62), { ry: r, bevel: 0.03 });
    }
    this.n('neon_cyan', x, y + s * 0.5, z, s * 1.045, 0.035, s * 0.3, r);
    this.n('neon_cyan', x, y + s * 0.5, z, s * 0.3, 0.035, s * 1.045, r);
  }

  barrier(x, z, ry, key = 'neon_amber', y = 0) {
    const g = this.A.cache('jersey', () => {
      const p = polyPrism([[-0.42, 0], [0.42, 0], [0.3, 0.3], [0.17, 0.52], [0.14, 1.02], [-0.14, 1.02], [-0.17, 0.52], [-0.3, 0.3]], 2.5, { bevel: 0.025 });
      p.rotateX(Math.PI / 2);
      p.computeBoundingBox();
      p.translate(0, -p.boundingBox.min.y, -(p.boundingBox.min.z + p.boundingBox.max.z) / 2);
      return p;
    });
    this.A.add('wall', g, newTrs(x, y, z, ry), { masks: [0.6, 0.45, 0] });
    this.A.box('concrete', x, y + 0.52, z, 0.5, 1.04, 2.55, ry);
    this.n(key, x, y + 0.8, z, 0.36, 0.045, 1.9, ry);
    this.glow(key, x, y + 0.02, z, 2.6, 2.6, 0.14);
  }

  vent(x, y, z) {
    this.b('panel_white', x, y, z, 2.2, 1.15, 1.5, { bevel: 0.07, solid: 'metal', masks: [0.4, 0.7, 0] });
    this.b('panel_dark', x, y + 1.1, z, 1.7, 0.1, 1.2, { bevel: 0.02 });
    this.A.addOnce('steel', new THREE.TorusGeometry(0.42, 0.05, 6, 20), newTrs(x, y + 1.21, z, 0, 1, 1, 1, Math.PI / 2, 0));
    for (let i = 0; i < 4; i++) this.b('steel', x, y + 0.25 + i * 0.2, z, 2.23, 0.05, 1.1, { bevel: 0.01 });
  }

  stall(x, z, i) {
    const n = ['neon_magenta', 'neon_amber', 'neon_cyan'][i % 3];
    this.b('panel_dark', x, 0, z, 2.6, 1.05, 1.1, { bevel: 0.05, solid: 'metal' });
    this.b('steel', x, 1.05, z, 2.8, 0.06, 1.3, { bevel: 0.015 });
    for (const s of [-1, 1]) this.b('steel', x + s * 1.25, 1.1, z, 0.07, 1.5, 0.07, { bevel: 0.01 });
    this.b('panel_orange', x, 2.55, z, 3.0, 0.1, 1.7, { bevel: 0.02, rx: 0.1 });
    this.n(n, x, 2.5, z + 0.84, 2.9, 0.06, 0.05);
    this.n(n, x, 0.18, z + 0.57, 2.5, 0.05, 0.03);
    for (let k = 0; k < 5; k++) {
      const c = ['panel_white', 'panel_teal', 'panel_orange'][k % 3];
      this.b(c, x - 1.0 + k * 0.48, 1.11, z + this.rng.range(-0.3, 0.3), 0.3, 0.18 + this.rng.float() * 0.16, 0.3, { ry: this.rng.range(0, 1), bevel: 0.03 });
    }
  }

  rack(x, z) {
    this.b('panel_dark', x, 0, z, 1.1, 2.5, 1.5, { bevel: 0.05, solid: 'metal' });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const k = this.rng.float() < 0.62 ? 'neon_cyan' : this.rng.float() < 0.6 ? 'neon_lime' : 'neon_red';
        this.n(k, x + s * 0.56, 0.42 + i * 0.22, z + this.rng.range(-0.42, 0.1), 0.02, 0.025, this.rng.range(0.12, 0.6));
      }
    }
    this.glow('neon_cyan', x, WALK + 0.012, z, 3, 3, 0.13);
  }

  /** A hover car, parked. Built from three extruded side profiles. */
  car(x, z, ry, key, neon, y = null) {
    const A = this.A;
    const gy = y ?? this.groundY(x, z);
    const m = newTrs(x, gy, z, ry);
    const prof = (id, pts, width, bevel) =>
      A.cache(id, () => {
        const s = new THREE.Shape();
        pts.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b)));
        s.closePath();
        const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
        g.translate(0, 0, -width / 2 + bevel);
        g.computeVertexNormals();
        return g;
      });
    const body = prof('carbody', [[-2.25, 0.42], [-2.32, 0.78], [-2.05, 1.0], [-0.9, 1.08], [0.9, 1.0], [2.05, 0.78], [2.38, 0.56], [2.2, 0.38], [1.0, 0.3], [-1.6, 0.3]], 1.86, 0.1);
    const cab = prof('carcab', [[-1.55, 0.98], [-0.95, 1.46], [0.1, 1.52], [1.15, 0.96]], 1.46, 0.09);
    const skirt = prof('carskirt', [[-1.9, 0.2], [-2.0, 0.42], [1.95, 0.42], [1.8, 0.2]], 1.96, 0.04);
    A.add(key, body, m, { masks: [0.3, 0.25, 0] });
    A.add('panel_dark', cab, m);
    A.add('panel_dark', skirt, m);
    const at = (lx, ly, lz, sx, sy, sz, k) => {
      const p = new THREE.Vector3(lx, ly, lz).applyMatrix4(m);
      this.n(k, p.x, p.y, p.z, sx, sy, sz, ry);
    };
    at(2.3, 0.66, 0, 0.12, 0.05, 1.5, 'neon_white');
    at(-2.34, 0.82, 0, 0.06, 0.07, 1.6, 'neon_red');
    for (const s of [-1, 1]) {
      at(0, 0.24, s * 0.99, 3.4, 0.05, 0.03, neon);
      // hover pods
      for (const t of [-1.4, 1.4]) {
        const p = new THREE.Vector3(t, 0.1, s * 0.78).applyMatrix4(m);
        this.b('steel', p.x, gy + 0.04, p.z, 0.7, 0.24, 0.36, { ry, bevel: 0.05 });
      }
    }
    const f = new THREE.Vector3(3.9, 0, 0).applyMatrix4(m);
    this.glow('neon_white', f.x, gy + 0.02, f.z, 4.2, 4.2, 0.28);
    this.glow(neon, x, gy + 0.018, z, 5.4, 5.4, 0.32);
    A.box('metal', x, gy + 0.62, z, 4.5, 1.0, 1.9, ry);
    A.box('metal', ...new THREE.Vector3(-0.3, 1.28, 0).applyMatrix4(m).toArray(), 2.0, 0.42, 1.5, ry);
  }

  container(x, z, ry, key, y = 0) {
    this.b(key, x, y, z, 6, 2.55, 2.4, { ry, bevel: 0.04, solid: 'metal', masks: [0.5, 0.5, 0] });
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const t = -2.75 + (5.5 * i) / (n - 1);
      this.b(key, x + c * t, y + 0.16, z - s * t, 0.17, 2.2, 2.5, { ry, bevel: 0.03, masks: [0.5, 0.5, 0] });
    }
    for (const t of [-2.95, 2.95]) {
      this.b('panel_dark', x + c * t, y - 0.01, z - s * t, 0.18, 2.6, 2.52, { ry, bevel: 0.03 });
    }
    this.n('neon_amber', x, y + 2.57, z, 5.6, 0.03, 0.08, ry);
  }

  lamp(x, z, ry, key) {
    const y = this.groundY(x, z);
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    this.b('panel_dark', x, y, z, 0.34, 0.9, 0.34, { bevel: 0.05, solid: 'metal' });
    this.b('steel', x, y + 0.9, z, 0.14, 5.2, 0.14, { bevel: 0.03 });
    this.b('panel_dark', x + nx * 0.9, y + 6.0, z + nz * 0.9, 0.3, 0.12, 2.1, { ry, bevel: 0.03 });
    this.n(key, x + nx * 0.9, y + 5.98, z + nz * 0.9, 0.18, 0.04, 1.9, ry);
    this.n(key, x + nx * 0.18, y + 2.6, z + nz * 0.18, 0.05, 2.4, 0.03, ry);
    this.glow(key, x + nx * 1.6, y + 0.02, z + nz * 1.6, 10, 10, 0.34);
  }

  kiosk(x, z, ry, i = 0) {
    const y = this.groundY(x, z);
    this.b('panel_dark', x, y, z, 1.3, 2.5, 0.5, { ry, bevel: 0.08, solid: 'metal' });
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(1.08, 1.85);
      const uv = g.getAttribute('uv');
      for (let k = 0; k < 4; k++) uv.setX(k, uv.getX(k) * 0.999 + i);
      this.A.add('screen', g, newTrs(x + nx * 0.262 * s, y + 1.4, z + nz * 0.262 * s, ry + (s < 0 ? Math.PI : 0)));
      g.dispose();
      this.glow([0.2, 0.6, 0.8], x + nx * 1.2 * s, y + 0.02, z + nz * 1.2 * s, 3.4, 3.4, 0.24);
    }
  }

  vending(x, z, ry, key) {
    const y = this.groundY(x, z);
    const nx = Math.sin(ry);
    const nz = Math.cos(ry);
    this.b('panel_teal', x, y, z, 1.05, 2.05, 0.85, { ry, bevel: 0.05, solid: 'metal' });
    this.n('neon_white', x + nx * 0.43 - nz * 0.12, y + 1.25, z + nz * 0.43 + nx * 0.12, 0.62, 1.2, 0.02, ry);
    for (let r = 0; r < 4; r++) this.b(['panel_orange', 'panel_teal', 'panel_dark', 'panel_orange'][r], x + nx * 0.44 - nz * 0.12, y + 0.72 + r * 0.29, z + nz * 0.44 + nx * 0.12, 0.6, 0.16, 0.05, { ry, bevel: 0.01 });
    this.n(key, x, y + 2.08, z, 1.07, 0.05, 0.87, ry);
    this.glow('neon_white', x + nx * 1.1, y + 0.02, z + nz * 1.1, 3.4, 3.4, 0.24);
  }

  planter(x, z, lx, lz, key) {
    const y = this.groundY(x, z);
    this.b('wall_dark', x, y, z, lx, 0.92, lz, { bevel: 0.07, solid: 'concrete' });
    this.b('pave', x, y + 0.92, z, lx + 0.16, 0.12, lz + 0.16, { bevel: 0.03 });
    this.n(key, x, y + 0.1, z, lx + 0.03, 0.05, lz + 0.03);
    this.glow(key, x, y + 0.02, z, lx + 3, lz + 3, 0.2);
  }

  // ------------------------------------------------------------- set pieces --
  square() {
    const lampKeys = ['neon_magenta', 'neon_cyan', 'neon_amber', 'neon_violet'];
    Q.forEach(({ sx, sz }, i) => {
      // An L of planters that shapes each corner, a kiosk and a lamp in it.
      this.planter(sx * 14.4, sz * 11.2, 5.6, 1.1, lampKeys[i]);
      this.planter(sx * 11.2, sz * 15.8, 1.1, 5.0, lampKeys[i]);
      this.kiosk(sx * 17.6, sz * 17.2, sx * sz > 0 ? 0.78 : -0.78, i % 3);
      this.lamp(sx * 19.6, sz * 10.4, -sx * Math.PI / 2, lampKeys[i]);
      this.light(NEON[lampKeys[i]], sx * 16, 4.6, sz * 13, 22, 17, 5);
    });
    this.car(6.8, 14.6, 1.9, 'panel_teal', 'neon_cyan');
    this.car(-15.6, 3.8, 0.4, 'panel_orange', 'neon_amber');
    this.car(-5.6, -16.4, 1.25, 'panel_white', 'neon_magenta');
    this.car(16.4, -3.4, 3.4, 'panel_dark', 'neon_violet');
    for (const [x, z, r] of [[-4.6, 13.4, 1.4], [-7.2, 12.6, 1.9], [5, -13.4, 1.7], [13.2, 4.8, 0.2], [-13.4, -5.2, 0.1], [-13.2, -8, 0.05]]) this.barrier(x, z, r);
    this.crate(10.4, 0, -7.6, 1.3);
    this.crate(11.7, 0, -8.3, 1.0);
    this.crate(-10.8, 0, 8.2, 1.35);
  }

  streets() {
    // North and south: barricades and wrecks. East and west: freight.
    this.barrier(-4.5, 24.8, Math.PI / 2, 'neon_red');
    this.barrier(0.3, 25.2, Math.PI / 2 + 0.06, 'neon_red');
    this.car(3.6, 30.6, 1.45, 'panel_white', 'neon_lime');
    this.container(-2.6, 34.2, 0.12, 'panel_teal');
    this.barrier(5.1, -25.4, Math.PI / 2, 'neon_red');
    this.barrier(0.3, -25.0, Math.PI / 2 - 0.05, 'neon_red');
    this.container(3.2, -32.4, 1.5, 'panel_orange');
    this.crate(-2.8, 0, -29.6, 1.35);
    this.crate(-3.9, 0, -30.8, 1.35);
    this.crate(-3.2, 1.35, -30.1, 1.05);
    this.container(29.4, 2.4, 0.06, 'panel_orange');
    this.container(29.8, 2.3, 0.02, 'panel_teal', 2.57);
    this.barrier(24.8, -3, 0, 'neon_amber');
    this.car(35.6, -3.4, 0.1, 'panel_dark', 'neon_magenta');
    this.container(-30, -2.6, -0.05, 'panel');
    this.barrier(-24.6, 3.2, 0.04, 'neon_amber');
    this.crate(-35, 0, 3.4, 1.35);
    this.crate(-36.5, 0, 3.0, 1.35);
    this.car(-24.8, -3.6, 1.7, 'panel_teal', 'neon_cyan');
    for (const s of [-1, 1]) {
      this.lamp(7.2, s * 28, -Math.PI / 2, s > 0 ? 'neon_cyan' : 'neon_magenta');
      this.lamp(-7.2, s * 35, Math.PI / 2, s > 0 ? 'neon_magenta' : 'neon_cyan');
      this.lamp(s * 27, 7.2, Math.PI, s > 0 ? 'neon_amber' : 'neon_violet');
      this.lamp(s * 34, -7.2, 0, s > 0 ? 'neon_violet' : 'neon_amber');
    }
    this.vending(8.4, 24.4, -Math.PI / 2, 'neon_magenta');
    this.vending(-8.4, -26, Math.PI / 2, 'neon_cyan');
    this.vending(24, 8.3, Math.PI, 'neon_lime');
    this.vending(-32, -8.3, 0, 'neon_magenta');
    this.light([1, 0.35, 0.7], 0, 5, 33, 18, 17, 3);
    this.light([0.4, 0.75, 1], 0, 5, -33, 18, 17, 3);
  }

  lane({ sx, sz, a, b }) {
    // Back lanes: tight, with bins, pipes and one glowing pad.
    this.crate(sx * 37.6, WALK, sz * 21.2, 1.15);
    this.b('corrugated', sx * 26, WALK, sz * 20.9, 1.8, 1.2, 1.0, { solid: 'metal', bevel: 0.05 });
    this.b('panel_dark', sx * 26, WALK + 1.2, sz * 20.9, 1.86, 0.1, 1.06, { bevel: 0.03 });
    this.crate(sx * 43.4, WALK, sz * 31, 1.3);
    this.crate(sx * 43.0, WALK, sz * 14.2, 1.3);
    this.crate(sx * 16, WALK, sz * 42.6, 1.3);
    this.barrier(sx * 29, sz * 42.4, Math.PI / 2, a, WALK);
    this.barrier(sx * 43.2, sz * 24, 0.06, b, WALK);
    for (let i = 0; i < 3; i++) {
      this.A.addOnce('steel', tubeY(0.07, 9, { radial: 8 }), newTrs(sx * (20.8 + 0.0) + i * 0.2 * sx, WALK, sz * 19.86));
    }
    for (const [px, pz] of JUMP_PADS.filter(([x, z]) => Math.sign(x) === sx && Math.sign(z) === sz)) {
      this.A.addOnce('panel_dark', tubeY(1.05, 0.12, { radial: 24 }), newTrs(px, WALK, pz));
      this.A.addOnce('neon_lime', new THREE.TorusGeometry(0.86, 0.045, 6, 32), newTrs(px, WALK + 0.14, pz, 0, 1, 1, 1, Math.PI / 2, 0));
      this.A.addOnce('neon_lime', new THREE.TorusGeometry(0.45, 0.035, 6, 24), newTrs(px, WALK + 0.14, pz, 0, 1, 1, 1, Math.PI / 2, 0));
      this.glow('neon_lime', px, WALK + 0.16, pz, 4.6, 4.6, 0.5);
    }
  }

  /** What is past the edge: a wall you cannot climb and towers over it. */
  edge() {
    const A = this.A;
    const rng = this.rng;
    const E = HALF;
    for (const s of [-1, 1]) {
      A.box('concrete', 0, 20, s * (E + 1), E * 2 + 6, 42, 2);
      A.box('concrete', s * (E + 1), 20, 0, 2, 42, E * 2 + 6);
    }
    const styles = ['facade_block', 'facade_glass', 'facade_grid'];
    const neon = ['neon_cyan', 'neon_magenta', 'neon_violet', 'neon_amber'];
    for (let side = 0; side < 4; side++) {
      const horiz = side < 2;
      const s = side % 2 ? 1 : -1;
      let t = -E - 8;
      while (t < E + 8) {
        const len = rng.range(8, 14);
        const gate = t < 7 && t + len > -7;
        if (gate) {
          // Street end: a barrier with a red hologram line, a canyon beyond it.
          const p = (u, y, dd) => (horiz ? [u, y, s * (E + dd)] : [s * (E + dd), y, u]);
          const sz3 = (l, h, w) => (horiz ? [l, h, w] : [w, h, l]);
          this.b('panel_dark', ...p(0, 0, 0.5), ...sz3(18, 3.4, 0.9), { bevel: 0.1 });
          for (let i = -4; i <= 4; i++) this.b(i % 2 ? 'panel_orange' : 'panel_dark', ...p(i * 1.95, 0.4, 0.02), ...sz3(1.5, 2.3, 0.14), { bevel: 0.04 });
          this.n('neon_red', ...p(0, 3.5, 0.3), ...sz3(17.6, 0.09, 0.09));
          this.n('neon_red', ...p(0, 0.2, 0.0), ...sz3(17.6, 0.05, 0.05));
          this.glow('neon_red', ...p(0, 0.024, -2.5), ...(horiz ? [20, 7] : [7, 20]), 0.3);
          for (const u of [-12.5, 12.5]) {
            const hh = rng.range(30, 44);
            const [bx, , bz] = p(u, 0, 7);
            this.b('wall_dark', bx, 0, bz, 9, 5, 13, { bevel: 0.05 });
            this.skin(styles[Math.floor(rng.float() * 3)], bx, 4, bz, 8.6, hh, 12.6);
            this.n(neon[Math.floor(rng.float() * 4)], bx, hh + 4, bz, 8.8, 0.12, 12.8);
          }
          t = 17;
          continue;
        }
        if (t < 0 && t + len > -17) {
          // stop at the gate's own towers
          const l2 = -17 - t;
          if (l2 > 3) this.edgeTower(horiz, s, t, l2, styles, neon);
          t = -7;
          continue;
        }
        this.edgeTower(horiz, s, t, len, styles, neon);
        t += len;
      }
    }
  }

  edgeTower(horiz, s, t, len, styles, neon) {
    const rng = this.rng;
    const depth = 12;
    const h = rng.range(12, 34);
    const c = s * (HALF + depth / 2 + 0.05);
    const x = horiz ? t + len / 2 : c;
    const z = horiz ? c : t + len / 2;
    const w = horiz ? len : depth;
    const d = horiz ? depth : len;
    const key = neon[Math.floor(rng.float() * 4)];
    this.b('wall_dark', x, 0, z, w, 4.4, d, { bevel: 0.04 });
    const f = s * (HALF - 0.02);
    const p = (u, y) => (horiz ? [u, y, f] : [f, y, u]);
    const sz = (l, hh, ww) => (horiz ? [l, hh, ww] : [ww, hh, l]);
    const bays = Math.max(2, Math.round(len / 3.4));
    for (let i = 0; i < bays; i++) {
      const u = t + (len / bays) * (i + 0.5);
      const kind = rng.float();
      this.b(kind < 0.6 ? 'corrugated' : 'panel', ...p(u, 0.1), ...sz(len / bays - 0.7, 3.1, 0.2), { bevel: 0.02, masks: [0.4, 0.6, 0] });
      if (kind > 0.45) this.n(key, ...p(u, 3.42), ...sz(len / bays - 0.9, 0.05, 0.3));
    }
    this.b('panel_dark', ...p(t + len / 2, 4.2), ...sz(len, 0.3, 1.1));
    this.n(key, ...p(t + len / 2, 4.18), ...sz(len - 0.4, 0.05, 1.14));
    this.glow(key, ...(horiz ? [t + len / 2, WALK + 0.013, f - s * 1.8] : [f - s * 1.8, WALK + 0.013, t + len / 2]), ...(horiz ? [len + 2, 5] : [5, len + 2]), 0.16);
    this.skin(styles[Math.floor(rng.float() * 3)], x, 4.4, z, w - 0.4, h, d - 0.4);
    this.b('panel_dark', x, h + 4.4, z, w, 0.6, d);
    if (rng.float() < 0.6) this.n(key, x, h + 4.9, z, w + 0.08, 0.24, d + 0.08);
    if (rng.float() < 0.55) {
      const i = Math.floor(rng.float() * SIGNS.V);
      const [px, , pz] = p(t + 1.4, 0);
      this.sign('v', i, px - (horiz ? 0 : s * 0.9), 9.4, pz - (horiz ? s * 0.9 : 0), 1.6, 5.2, horiz ? Math.PI / 2 : 0, true);
    }
  }

  /** Monorail overhead along the north and south street. */
  rail() {
    const x = -4.6;
    const y = 13;
    this.b('panel_dark', x, y, 0, 1.0, 0.9, 150, { bevel: 0.1 });
    this.n('neon_cyan', x - 0.53, y + 0.2, 0, 0.05, 0.12, 150);
    this.n('neon_cyan', x + 0.53, y + 0.2, 0, 0.05, 0.12, 150);
    for (const z of [-40.6, -23.6, 23.6, 40.6]) {
      this.b('wall_dark', -7.7, 0, z, 0.9, y + 0.3, 0.9, { bevel: 0.12, solid: 'concrete' });
      this.b('wall_dark', -6.2, y - 0.5, z, 3.9, 0.6, 0.9, { bevel: 0.1 });
    }
    this.railY = y;
    this.railX = x;
  }

  cables() {
    const rng = this.rng;
    const A = this.A;
    const span = (a, b, sag, r = 0.022) => A.addOnce('rubber', catenaryTube(a, b, sag, r, { seg: 14, radial: 4 }), null);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const z = s * rng.range(23, 35.5);
        span([9, rng.range(6, 11), z], [-9, rng.range(6, 11), z + rng.range(-2, 2)], rng.range(0.6, 1.6));
        const x = s * rng.range(22, 34.5);
        span([x, rng.range(6, 11), 9], [x + rng.range(-2, 2), rng.range(6, 11), -9], rng.range(0.6, 1.6));
      }
      // Strings of lanterns across each street.
      for (const [zz, key] of [[27, 'neon_amber'], [32.5, 'neon_magenta']]) {
        const L = 9;
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          const y = 7.4 - Math.sin(t * Math.PI) * 1.3;
          this.n(k % 2 ? key : 'neon_white', -L + 2 * L * t, y - 0.22, s * zz, 0.16, 0.24, 0.16);
        }
        span([-L, 7.4, s * zz], [L, 7.4, s * zz], 1.3, 0.015);
      }
    }
  }
}

const three = ([x, z], y) => [x, y, z];
const mid = three;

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
