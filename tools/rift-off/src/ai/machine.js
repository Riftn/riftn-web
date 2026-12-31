import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, blob, latheZ, extrude, rodZ, tubeZ, ring, dome } from '../weapons/geometry.js';

/**
 * The walking machines.
 *
 * Built to look after a city that is gone, still running. Each has a body in
 * two halves, a neck, a head with one lens, a gun on a mount and four legs of
 * three parts. Everything is rigid: a part belongs to exactly one bone, and is
 * modelled in that bone's own space (joint at the origin, running along +Z, +Y
 * up). The whole machine is one mesh and one draw.
 *
 * Nothing here is a recorded clip. `Walker` plants the feet on the ground and
 * steps them, hangs the body on the feet, and points the head and the gun.
 */

export const BONES = ['Body', 'Rump', 'Neck', 'Head', 'Gun', 'Tail'];
export const LEGS = ['FL', 'FR', 'HL', 'HR'];
for (const l of LEGS) BONES.push(`Hip${l}`, `Upper${l}`, `Lower${l}`, `Foot${l}`);
const INDEX = new Map(BONES.map((n, i) => [n, i]));

/** Paint: colour, roughness, metalness, glow. */
const P = {
  frame: [[0.04, 0.038, 0.036], 0.6, 0.7, 0],
  steel: [[0.2, 0.19, 0.175], 0.42, 0.85, 0],
  bright: [[0.42, 0.41, 0.39], 0.26, 0.95, 0],
  rubber: [[0.022, 0.021, 0.02], 0.85, 0, 0],
  rust: [[0.17, 0.082, 0.042], 0.85, 0.3, 0],
  leaf: [[0.075, 0.12, 0.028], 0.7, 0, 0],
  leaf2: [[0.14, 0.17, 0.045], 0.7, 0, 0],
  petal: [[0.75, 0.5, 0.07], 0.8, 0, 0],
  eye: [[1, 1, 1], 0.2, 0, 1],
  cell: [[1, 0.55, 0.14], 0.4, 0, -0.55],
};

/**
 * Measures in metres. `hip` is the height of the hip joint when it stands,
 * `half` half the distance between front and hind legs, `wide` half the
 * distance between left and right, `up` / `low` / `foot` the three leg parts.
 */
export const BUILDS = {
  strider: { hip: 1.16, half: 0.5, wide: 0.25, up: 0.62, low: 0.6, foot: 0.24, body: [0.36, 0.34], neck: 0.34, headAt: [0, 0.1, 0.62], gunAt: [0, 0.36, 0.12], stride: 1.15, lift: 0.24, weight: 1 },
  hound: { hip: 0.72, half: 0.36, wide: 0.17, up: 0.4, low: 0.36, foot: 0.18, body: [0.24, 0.23], neck: 0.24, headAt: [0, 0.07, 0.45], gunAt: [0, 0.2, 0.05], stride: 1.25, lift: 0.2, weight: 0.6 },
  bull: { hip: 1.28, half: 0.62, wide: 0.38, up: 0.66, low: 0.62, foot: 0.26, body: [0.62, 0.6], neck: 0.3, headAt: [0, -0.02, 0.86], gunAt: [0, 0.6, 0.0], stride: 1.1, lift: 0.2, weight: 1.9 },
  watcher: { hip: 2.05, half: 0.34, wide: 0.2, up: 1.12, low: 1.08, foot: 0.3, body: [0.34, 0.3], neck: 0.62, headAt: [0, 0.2, 0.36], gunAt: [0.0, 0.1, 0.3], stride: 1.7, lift: 0.34, weight: 1.1 },
  king: { hip: 2.3, half: 1.0, wide: 0.55, up: 1.2, low: 1.12, foot: 0.44, body: [0.95, 0.95], neck: 0.7, headAt: [0, 0.18, 1.45], gunAt: [0, 0.95, 0.35], stride: 2.1, lift: 0.4, weight: 4 },
};

const moved = (g, x, y, z, rx = 0, ry = 0, rz = 0) => {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
};

class Builder {
  constructor(rng) {
    this.parts = [];
    this.rng = rng;
  }

  add(bone, paint, geo) {
    this.parts.push({ geo: geo.getIndex() ? geo.toNonIndexed() : geo, paint, bone: INDEX.get(bone) });
    return this;
  }

  /** Plate cut from a side profile of [forward, up] points, facing outwards. */
  plate(bone, paint, pts, thick, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = extrude(pts, thick, { bevel: Math.min(0.012, thick * 0.34), bevelSegments: 2 });
    g.rotateY(-Math.PI / 2);
    return this.add(bone, paint, moved(g, x, y, z, rx, ry, rz));
  }

  /** A hose or cable sagging between two points. */
  hose(bone, paint, a, b, r, sag = 0.06, n = 8) {
    const m = new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2);
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), m, new THREE.Vector3(...b));
    return this.add(bone, paint, new THREE.TubeGeometry(c, n, r, 7, false));
  }

  /** What has started growing on it. */
  growth(bone, x, y, z, w, d, n, tall = 0.1) {
    const r = this.rng;
    for (let i = 0; i < n; i++) {
      const h = tall * r.range(0.5, 1.3);
      const g = new THREE.PlaneGeometry(0.02 + h * 0.08, h, 1, 3);
      g.translate(0, h / 2, 0);
      const p = g.attributes.position;
      const lean = r.range(0.2, 0.9);
      for (let k = 0; k < p.count; k++) {
        const t = p.getY(k) / h;
        p.setX(k, p.getX(k) * (1 - t * 0.85));
        p.setZ(k, t * t * h * lean);
      }
      g.computeVertexNormals();
      const back = g.clone();
      back.setIndex([...back.getIndex().array].reverse());
      const px = x + r.signed() * w;
      const pz = z + r.signed() * d;
      const ry = r.float() * 6.28;
      const paint = r.float() < 0.5 ? P.leaf : P.leaf2;
      this.add(bone, paint, moved(g, px, y - 0.01, pz, 0, ry));
      this.add(bone, paint, moved(back, px, y - 0.01, pz, 0, ry));
      if (r.float() < 0.07) this.add(bone, P.petal, moved(blob(0.022, 0.014, 0.022, 0.006, 1), px, y + h * 0.9, pz));
    }
    // a cushion of moss under it
    this.add(bone, P.leaf, moved(blob(w * 1.7, 0.035, d * 1.7, 0.016, 2), x, y, z));
    return this;
  }

  build() {
    let count = 0;
    for (const p of this.parts) count += p.geo.getAttribute('position').count;
    const pos = new Float32Array(count * 3);
    const nrm = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const surf = new Float32Array(count * 3);
    const si = new Uint16Array(count * 4);
    const sw = new Float32Array(count * 4);
    let o = 0;
    for (const { geo, paint, bone } of this.parts) {
      const gp = geo.getAttribute('position');
      const gn = geo.getAttribute('normal');
      const [c, rough, metal, glow] = paint;
      for (let i = 0; i < gp.count; i++, o++) {
        const ny = gn.getY(i);
        pos.set([gp.getX(i), gp.getY(i), gp.getZ(i)], o * 3);
        nrm.set([gn.getX(i), ny, gn.getZ(i)], o * 3);
        const shade = glow ? 1 : 0.66 + 0.34 * Math.min(1, ny * 0.7 + 0.85);
        col.set([c[0] * shade, c[1] * shade, c[2] * shade], o * 3);
        surf.set([rough, metal, glow], o * 3);
        si[o * 4] = bone;
        sw[o * 4] = 1;
      }
      geo.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('surf', new THREE.BufferAttribute(surf, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const out = mergeVertices(g, 1e-5);
    g.dispose();
    return out;
  }
}

/* -------------------------------------------------------------------------- */
/*  parts                                                                     */
/* -------------------------------------------------------------------------- */

/** One leg: hip drum, thigh with a piston, open shin, ankle and a split foot. */
function leg(B, name, D, side, hind, shell, k) {
  const out = side; // +1 left, -1 right
  // hip: a drum on the body side and a cap outside
  B.add(`Hip${name}`, P.frame, moved(rodZ(0.105 * k, 0.105 * k, 0.12 * k, 18, 0.012), 0, 0, 0, 0, Math.PI / 2));
  B.add(`Hip${name}`, shell, moved(rodZ(0.09 * k, 0.074 * k, 0.05 * k, 8, 0.012), out * 0.08 * k, 0, 0, 0, (out * Math.PI) / 2));
  B.add(`Hip${name}`, P.bright, moved(rodZ(0.024 * k, 0.024 * k, 0.03 * k, 6, 0.004), out * 0.112 * k, 0, 0, 0, (out * Math.PI) / 2));

  // thigh
  const u = D.up;
  const prof = [[-0.04 * k, 0.075 * k], [u * 0.34, 0.088 * k], [u * 0.8, 0.052 * k], [u + 0.01, 0.042 * k], [u + 0.01, -0.042 * k], [u * 0.7, -0.046 * k], [u * 0.2, -0.07 * k], [-0.05 * k, -0.06 * k]];
  B.plate(`Upper${name}`, P.frame, prof, 0.075 * k, 0, 0, 0);
  const cover = [[0.02 * k, 0.085 * k], [u * 0.36, 0.104 * k], [u * 0.76, 0.066 * k], [u * 0.82, 0.0], [u * 0.56, -0.05 * k], [u * 0.16, -0.055 * k]];
  B.plate(`Upper${name}`, shell, cover, 0.028 * k, out * 0.052 * k, 0, 0, 0, 0, out * 0.05);
  for (const [z, y] of [[u * 0.2, 0.06], [u * 0.66, 0.045], [u * 0.3, -0.03]]) B.add(`Upper${name}`, P.steel, moved(rodZ(0.009 * k, 0.009 * k, 0.012, 6, 0.002), out * 0.068 * k, y * k, z, 0, Math.PI / 2));
  const back = hind ? 1 : -1;
  B.add(`Upper${name}`, P.steel, moved(rodZ(0.024 * k, 0.024 * k, u * 0.42, 12, 0.004), 0, -0.078 * k * (back > 0 ? 1 : 1), u * 0.38, 0.05));
  B.add(`Upper${name}`, P.bright, moved(rodZ(0.013 * k, 0.013 * k, u * 0.36, 10, 0.002), 0, -0.067 * k, u * 0.74, 0.05));

  // knee
  B.add(`Lower${name}`, P.frame, moved(rodZ(0.062 * k, 0.062 * k, 0.12 * k, 16, 0.008), 0, 0, 0, 0, Math.PI / 2));
  B.add(`Lower${name}`, P.steel, moved(rodZ(0.04 * k, 0.034 * k, 0.15 * k, 12, 0.006), 0, 0, 0, 0, Math.PI / 2));
  // shin: two rails with daylight between them, and a shin guard
  const l = D.low;
  for (const s of [-1, 1]) B.plate(`Lower${name}`, P.steel, [[0, 0.034 * k], [l * 0.5, 0.026 * k], [l, 0.026 * k], [l, -0.026 * k], [l * 0.5, -0.018 * k], [0, -0.034 * k]], 0.02 * k, s * 0.038 * k, 0, 0);
  B.add(`Lower${name}`, P.frame, moved(rodZ(0.017 * k, 0.017 * k, l * 0.8, 10, 0.003), 0, -0.012 * k, l * 0.52));
  B.plate(`Lower${name}`, shell, [[l * 0.12, 0.03 * k], [l * 0.2, 0.07 * k], [l * 0.55, 0.062 * k], [l * 0.86, 0.036 * k], [l * 0.86, 0.022 * k], [l * 0.3, 0.02 * k]], 0.092 * k, 0, 0, 0);
  B.hose(`Lower${name}`, P.rubber, [out * 0.05 * k, -0.02 * k, l * 0.04], [out * 0.045 * k, -0.02 * k, l * 0.9], 0.0085 * k, 0.04 * k);

  // ankle, shank and the foot itself
  const f = D.foot;
  B.add(`Foot${name}`, P.frame, moved(rodZ(0.043 * k, 0.043 * k, 0.11 * k, 14, 0.006), 0, 0, 0, 0, Math.PI / 2));
  B.plate(`Foot${name}`, P.steel, [[0, 0.03 * k], [f * 0.82, 0.026 * k], [f * 0.82, -0.026 * k], [0, -0.03 * k]], 0.05 * k, 0, 0, 0);
  B.add(`Foot${name}`, P.rust, moved(rodZ(0.054 * k, 0.082 * k, f * 0.26, 10, 0.01), 0, 0, f * 0.86));
  for (let i = -1; i <= 1; i++) {
    const t = blob(0.045 * k, 0.12 * k, 0.05 * k, 0.012 * k, 2);
    B.add(`Foot${name}`, P.frame, moved(t, i * 0.05 * k, 0.05 * k - Math.abs(i) * 0.012 * k, f * 0.95, 0.12, 0, -i * 0.35));
  }
  B.add(`Foot${name}`, P.frame, moved(blob(0.05 * k, 0.055 * k, 0.045 * k, 0.012 * k, 2), 0, -0.062 * k, f * 0.95, -0.1));
}

/** The head: a hooded box round one lens. `s` is its size. */
function head(B, s, shell, o = {}) {
  const add = (p, g) => B.add('Head', p, g);
  const lz = (o.long ?? 0.34) * s;
  // skull and hood
  B.plate('Head', P.frame, [[-0.1 * s, 0.07 * s], [lz * 0.8, 0.065 * s], [lz, 0.03 * s], [lz, -0.06 * s], [lz * 0.5, -0.09 * s], [-0.08 * s, -0.075 * s]], 0.17 * s, 0, 0, 0);
  B.plate('Head', shell, [[-0.13 * s, 0.085 * s], [lz * 0.5, 0.112 * s], [lz * 1.12, 0.088 * s], [lz * 1.16, 0.066 * s], [lz * 0.6, 0.066 * s], [-0.12 * s, 0.05 * s]], 0.215 * s, 0, 0, 0);
  for (const e of [-1, 1]) {
    B.plate('Head', shell, [[-0.08 * s, 0.058 * s], [lz * 0.62, 0.062 * s], [lz * 1.04, 0.05 * s], [lz * 0.86, -0.01 * s], [lz * 0.4, -0.055 * s], [-0.06 * s, -0.045 * s]], 0.022 * s, e * 0.1 * s, 0, 0, 0, 0, e * 0.06);
    add(P.steel, moved(rodZ(0.034 * s, 0.03 * s, 0.03 * s, 12, 0.005), e * 0.122 * s, 0.0, 0.02 * s, 0, Math.PI / 2));
    // two small sensors under the hood
    add(P.bright, moved(rodZ(0.013 * s, 0.013 * s, 0.04 * s, 10, 0.002), e * 0.062 * s, 0.036 * s, lz + 0.004 * s));
    B.hose('Head', P.rubber, [e * 0.075 * s, -0.05 * s, -0.09 * s], [e * 0.082 * s, -0.045 * s, lz * 0.6], 0.011 * s, 0.05 * s);
  }
  // the lens
  add(P.frame, moved(tubeZ(0.066 * s, 0.045 * s, 0.09 * s, 26, 0.004), 0, -0.012 * s, lz + 0.014 * s));
  add(P.steel, moved(tubeZ(0.072 * s, 0.058 * s, 0.018 * s, 26, 0.003), 0, -0.012 * s, lz + 0.05 * s));
  add(P.bright, moved(tubeZ(0.047 * s, 0.035 * s, 0.012 * s, 24, 0.002), 0, -0.012 * s, lz + 0.034 * s));
  const eye = dome(0.0365 * s, 20, 0.55);
  add(P.eye, moved(eye, 0, -0.012 * s, lz + 0.008 * s));
  // jaw: cooling fins
  for (let i = 0; i < 4; i++) add(P.steel, moved(box(0.12 * s, 0.03 * s, 0.009 * s, 0.002, 1), 0, -0.088 * s, lz * (0.18 + i * 0.16)));
  if (o.antenna) {
    for (const e of [-1, 1]) add(P.frame, moved(rodZ(0.0045 * s, 0.002 * s, 0.34 * s, 6, 0.001), e * 0.09 * s, 0.2 * s, -0.12 * s, -1.05, 0, -e * 0.25));
  }
}

/** Two-barrelled gun on a cradle, built along +Z from the pivot. */
function gun(B, kind, s, shell) {
  const add = (p, g) => B.add('Gun', p, g);
  if (kind === 'none') return 0.3;
  add(P.frame, moved(rodZ(0.075 * s, 0.085 * s, 0.05 * s, 14, 0.008), 0, -0.06 * s, 0, Math.PI / 2));
  add(P.frame, moved(box(0.09 * s, 0.1 * s, 0.24 * s, 0.014, 2), 0, 0, 0.02 * s));
  B.plate('Gun', shell, [[-0.13 * s, 0.068 * s], [0.13 * s, 0.068 * s], [0.18 * s, 0.03 * s], [0.12 * s, -0.045 * s], [-0.11 * s, -0.045 * s]], 0.13 * s, 0, 0, 0);
  if (kind === 'long') {
    add(P.steel, moved(rodZ(0.022 * s, 0.016 * s, 0.95 * s, 16, 0.003), 0, 0.012 * s, 0.6 * s));
    add(P.rust, moved(tubeZ(0.034 * s, 0.017 * s, 0.1 * s, 14, 0.004), 0, 0.012 * s, 1.06 * s));
    for (let i = 0; i < 5; i++) add(P.frame, moved(tubeZ(0.03 * s, 0.018 * s, 0.014 * s, 14, 0.002), 0, 0.012 * s, (0.3 + i * 0.05) * s));
    return 1.13 * s;
  }
  if (kind === 'wide') {
    for (const e of [-1, 1]) {
      add(P.steel, moved(tubeZ(0.052 * s, 0.038 * s, 0.4 * s, 18, 0.004), e * 0.062 * s, 0.005 * s, 0.32 * s));
      add(P.rust, moved(tubeZ(0.062 * s, 0.045 * s, 0.05 * s, 18, 0.005), e * 0.062 * s, 0.005 * s, 0.5 * s));
    }
    return 0.54 * s;
  }
  if (kind === 'drum') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(P.steel, moved(rodZ(0.017 * s, 0.017 * s, 0.6 * s, 10, 0.002), Math.cos(a) * 0.05 * s, Math.sin(a) * 0.05 * s, 0.44 * s));
    }
    for (const z of [0.3, 0.5, 0.7]) add(P.frame, moved(tubeZ(0.076 * s, 0.02 * s, 0.024 * s, 18, 0.003), 0, 0, z * s));
    return 0.77 * s;
  }
  for (const e of [-1, 1]) {
    add(P.steel, moved(rodZ(0.014 * s, 0.012 * s, 0.42 * s, 12, 0.002), e * 0.03 * s, 0.004 * s, 0.32 * s));
    add(P.frame, moved(tubeZ(0.022 * s, 0.0125 * s, 0.06 * s, 12, 0.002), e * 0.03 * s, 0.004 * s, 0.52 * s));
  }
  add(P.frame, moved(rodZ(0.05 * s, 0.05 * s, 0.07 * s, 16, 0.006), 0.085 * s, -0.02 * s, 0, 0, Math.PI / 2));
  return 0.57 * s;
}

/** The body: a frame, armour hung on it in pieces, and the battery at the back. */
function body(B, D, shell, trim, o = {}) {
  const [w, h] = D.body;
  const L = D.half;
  const k = w / 0.36;
  // front half
  const front = [[L * 0.98, h * 0.12], [L * 0.86, h * 0.42], [L * 0.2, h * 0.5], [-0.12 * L, h * 0.42], [-0.12 * L, -h * 0.4], [L * 0.5, -h * 0.5], [L * 0.94, -h * 0.28]];
  B.plate('Body', P.frame, front, w * 0.62, 0, 0, 0);
  B.plate('Body', shell, [[L * 1.02, h * 0.2], [L * 0.88, h * 0.55], [L * 0.1, h * 0.62], [L * 0.02, h * 0.5], [L * 0.2, h * 0.46], [L * 0.94, h * 0.14]], w * 0.74, 0, 0, 0);
  for (const e of [-1, 1]) {
    // flank plates: each one its own piece, none of them quite straight any more
    B.plate('Body', shell, [[L * 0.94, h * 0.36], [L * 0.46, h * 0.46], [L * 0.4, -h * 0.12], [L * 0.62, -h * 0.4], [L * 0.94, -h * 0.2]], 0.026 * k, e * w * 0.41, 0, 0, 0, 0, e * 0.1);
    B.plate('Body', trim, [[L * 0.4, h * 0.44], [-L * 0.04, h * 0.42], [-L * 0.02, -h * 0.3], [L * 0.34, -h * 0.36]], 0.022 * k, e * w * 0.395, 0.004, 0, 0.02, e * 0.02, e * 0.07);
    for (const [z, y] of [[0.86, 0.26], [0.54, 0.34], [0.52, -0.16], [0.1, 0.3], [0.14, -0.22]]) B.add('Body', P.steel, moved(rodZ(0.011 * k, 0.011 * k, 0.014, 6, 0.002), e * w * 0.452, y * h, z * L, 0, Math.PI / 2));
    B.hose('Body', P.rubber, [e * w * 0.3, -h * 0.36, L * 0.7], [e * w * 0.3, -h * 0.3, -L * 0.2], 0.016 * k, h * 0.22);
    B.hose('Body', P.rust, [e * w * 0.2, -h * 0.4, L * 0.6], [e * w * 0.24, -h * 0.34, -L * 0.24], 0.01 * k, h * 0.16);
  }
  // grille on the chest
  for (let i = 0; i < 5; i++) B.add('Body', P.steel, moved(box(w * 0.5, 0.012 * k, 0.03 * k, 0.003, 1), 0, h * (0.06 - i * 0.09), L * (0.965 - i * 0.012), 0.5));
  // vents along the back
  for (let i = 0; i < 4; i++) B.add('Body', P.frame, moved(box(w * 0.36, 0.02 * k, 0.022 * k, 0.004, 1), 0, h * 0.605, L * (0.2 + i * 0.11), 0.5));

  // the joint between the halves: a bellows
  B.add('Rump', P.rubber, moved(latheZ([[-0.12 * k, w * 0.2], [-0.09 * k, w * 0.27], [-0.06 * k, w * 0.22], [-0.03 * k, w * 0.27], [0, w * 0.22], [0.03 * k, w * 0.27], [0.06 * k, w * 0.22], [0.09 * k, w * 0.26], [0.12 * k, w * 0.2]], 18), 0, 0, 0));
  // hind half
  const hind = [[-L * 0.06, h * 0.4], [-L * 0.75, h * 0.44], [-L * 0.98, h * 0.2], [-L * 0.92, -h * 0.26], [-L * 0.4, -h * 0.42], [-L * 0.06, -h * 0.34]];
  B.plate('Rump', P.frame, hind, w * 0.56, 0, 0, 0);
  B.plate('Rump', shell, [[-L * 0.12, h * 0.54], [-L * 0.74, h * 0.56], [-L * 1.02, h * 0.3], [-L * 0.98, h * 0.18], [-L * 0.7, h * 0.4], [-L * 0.12, h * 0.4]], w * 0.68, 0, 0, 0);
  for (const e of [-1, 1]) {
    B.plate('Rump', shell, [[-L * 0.14, h * 0.4], [-L * 0.66, h * 0.4], [-L * 0.6, -h * 0.1], [-L * 0.3, -h * 0.34], [-L * 0.14, -h * 0.28]], 0.024 * k, e * w * 0.375, 0, 0, 0, 0, e * 0.09);
    B.hose('Rump', P.rubber, [e * w * 0.24, h * 0.3, -L * 0.94], [e * w * 0.3, -h * 0.2, -L * 0.7], 0.012 * k, h * 0.1);
  }
  // the battery: the one part it cannot spare
  const by = h * 0.06;
  B.add('Rump', P.frame, moved(tubeZ(w * 0.27, w * 0.2, 0.09 * k, 20, 0.008), 0, by, -L * 0.98));
  B.add('Rump', P.cell, moved(rodZ(w * 0.195, w * 0.195, 0.07 * k, 20, 0.008), 0, by, -L * 0.98));
  for (let i = 0; i < 3; i++) B.add('Rump', P.steel, moved(box(w * 0.42, 0.014 * k, 0.018 * k, 0.003, 1), 0, by + (i - 1) * w * 0.12, -L * 0.98 - 0.045 * k));

  B.growth('Body', 0, h * 0.62, L * 0.62, w * 0.24, L * 0.18, o.grass ?? 16, 0.13 * k);
  B.growth('Rump', w * 0.04, h * 0.56, -L * 0.45, w * 0.22, L * 0.22, o.grass ?? 16, 0.15 * k);
}

function neck(B, D, k) {
  const n = D.neck;
  B.add('Neck', P.frame, moved(rodZ(0.05 * k, 0.05 * k, 0.13 * k, 14, 0.006), 0, 0, 0, 0, Math.PI / 2));
  for (const e of [-1, 1]) {
    B.add('Neck', P.steel, moved(rodZ(0.022 * k, 0.022 * k, n, 10, 0.003), e * 0.036 * k, 0, n / 2));
    B.hose('Neck', P.rubber, [e * 0.05 * k, -0.02 * k, -0.02], [e * 0.045 * k, -0.02 * k, n], 0.012 * k, 0.05 * k);
  }
  const rings = Math.max(3, Math.round(n / (0.07 * k)));
  for (let i = 0; i < rings; i++) B.add('Neck', i % 2 ? P.rust : P.frame, moved(blob(0.115 * k, 0.09 * k, 0.026 * k, 0.012 * k, 2), 0, 0, (n * (i + 0.5)) / rings));
}

/** Antlers of bent bar, hung with creeper: what the old one is known by. */
function antlers(B, s) {
  const r = B.rng;
  for (const e of [-1, 1]) {
    const main = [];
    let p = new THREE.Vector3(e * 0.09 * s, 0.1 * s, -0.02 * s);
    const dir = new THREE.Vector3(e * 0.75, 0.8, -0.35).normalize();
    for (let i = 0; i < 7; i++) {
      main.push(p.clone());
      p = p.clone().addScaledVector(dir, 0.15 * s);
      dir.x += e * (i < 3 ? 0.1 : -0.26);
      dir.y += 0.1;
      dir.z += i < 3 ? -0.05 : 0.22;
      dir.normalize();
    }
    B.add('Head', P.rust, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(main), 16, 0.017 * s, 7));
    for (const i of [1, 2, 3, 4, 5]) {
      const a = main[i];
      const b = a.clone().add(new THREE.Vector3(e * r.range(-0.05, 0.16), r.range(0.12, 0.2), r.range(0.1, 0.24)).multiplyScalar(s));
      const m = a.clone().lerp(b, 0.5).add(new THREE.Vector3(e * 0.03 * s, -0.02 * s, 0));
      B.add('Head', P.rust, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, b]), 6, 0.011 * s, 6));
      // creeper hanging from the fork
      const n = 5;
      const len = r.range(0.14, 0.34) * s;
      for (let k = 0; k < n; k++) {
        const g = new THREE.CircleGeometry(0.02 * s, 5);
        g.scale(0.8, 1.2, 1);
        const back = g.clone();
        back.setIndex([...back.getIndex().array].reverse());
        const at = [m.x + r.signed() * 0.02 * s, m.y - (len * k) / n, m.z + r.signed() * 0.02 * s];
        const ry = r.float() * 6;
        B.add('Head', k % 2 ? P.leaf : P.leaf2, moved(g, ...at, 0.4, ry));
        B.add('Head', k % 2 ? P.leaf : P.leaf2, moved(back, ...at, 0.4, ry));
      }
    }
  }
}

/** A sapling that took root on its back. */
function sapling(B, y, z, s) {
  const r = B.rng;
  const pts = [[0, y - 0.05, z], [0.04 * s, y + 0.3 * s, z - 0.03 * s], [-0.03 * s, y + 0.62 * s, z + 0.03 * s], [0.03 * s, y + 0.95 * s, z]].map((p) => new THREE.Vector3(...p));
  B.add('Rump', P.rust, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.028 * s, 7));
  for (let i = 0; i < 90; i++) {
    const a = r.float() * 6.28;
    const h = r.float();
    const rad = Math.sqrt(r.float()) * 0.42 * s * (1 - Math.abs(h - 0.4) * 0.9);
    const g = new THREE.CircleGeometry(0.05 * s * r.range(0.7, 1.3), 5);
    g.scale(0.75, 1.25, 1);
    const back = g.clone();
    back.setIndex([...back.getIndex().array].reverse());
    const at = [Math.cos(a) * rad, y + (0.55 + h * 0.62) * s, z + Math.sin(a) * rad];
    const rx = r.range(-1.2, 0.4);
    const ry = r.float() * 6.28;
    const paint = r.float() < 0.55 ? P.leaf2 : P.leaf;
    B.add('Rump', paint, moved(g, ...at, rx, ry));
    B.add('Rump', paint, moved(back, ...at, rx, ry));
  }
}

/** Build one kind of machine. `V` is its entry in VARIANTS. */
export function buildMachine(V, rng) {
  const D = BUILDS[V.build];
  const B = new Builder(rng);
  const shell = [V.shell, 0.56, 0.28, 0];
  const trim = [V.trim, 0.6, 0.35, 0];
  const k = D.body[0] / 0.36;
  const lk = { strider: 1, hound: 0.62, bull: 1.35, watcher: 0.92, king: 2.05 }[V.build];
  const hk = { strider: 1.15, hound: 0.86, bull: 1.35, watcher: 1.25, king: 2.5 }[V.build];
  body(B, D, shell, trim, { grass: V.build === 'king' ? 60 : V.build === 'hound' ? 8 : 18 });
  neck(B, D, V.build === 'king' ? 2 : V.build === 'hound' ? 0.7 : V.build === 'bull' ? 1.5 : 0.9);
  head(B, hk, shell, { long: V.build === 'hound' ? 0.3 : 0.32, antenna: V.build === 'strider' || V.build === 'hound' });
  const reach = gun(B, V.mount, { strider: 1, hound: 0.7, bull: 1.5, watcher: 0.9, king: 2.1 }[V.build], shell);
  LEGS.forEach((n, i) => leg(B, n, D, i % 2 ? -1 : 1, i > 1, shell, lk));

  // tail: an aerial that whips behind it
  const tl = 0.5 * Math.sqrt(k);
  B.add('Tail', P.frame, moved(rodZ(0.016 * k, 0.005 * k, tl, 8, 0.002), 0, 0, tl / 2));
  B.add('Tail', trim, moved(blob(0.05 * k, 0.012 * k, 0.09 * k, 0.004, 2), 0, 0, tl));

  if (V.build === 'hound') {
    // teeth: two steel hooks beside the lens, and spines down the back
    for (const e of [-1, 1]) B.plate('Head', P.bright, [[0.2, -0.03], [0.36, -0.045], [0.43, -0.12], [0.33, -0.085], [0.2, -0.07]], 0.014, e * 0.065, 0, 0);
    for (let i = 0; i < 5; i++) B.plate(i < 3 ? 'Body' : 'Rump', P.rust, [[0.05, 0], [-0.03, 0.09], [-0.05, 0]], 0.012, 0, D.body[1] * 0.58, 0.26 - i * 0.13);
  }
  if (V.build === 'bull') {
    // a ram on the front, bent from the blade of a digger
    const ram = latheZ([[-0.42, 0.5], [-0.42, 0.54], [0.42, 0.54], [0.42, 0.5]], 10, -0.6, 1.2);
    ram.rotateY(Math.PI / 2);
    ram.computeBoundingBox();
    const c = ram.boundingBox.getCenter(new THREE.Vector3());
    ram.translate(-c.x, -c.y, -c.z);
    if (Math.abs(ram.boundingBox.max.y - ram.boundingBox.min.y) < Math.abs(ram.boundingBox.max.z - ram.boundingBox.min.z)) ram.rotateX(Math.PI / 2);
    B.add('Body', P.rust, moved(ram, 0, -0.2, 0.92, 0.15));
    for (const e of [-1, 1]) {
      const horn = latheZ([[0, 0.055], [0.2, 0.046], [0.42, 0.026], [0.52, 0.004]], 10);
      B.add('Body', P.steel, moved(horn, e * 0.3, 0.12, 0.72, -0.25, e * 0.35));
      B.plate('Body', trim, [[0.62, 0.42], [0.0, 0.46], [0.06, 0.1], [0.5, 0.02]], 0.05, e * 0.35, 0.06, 0, 0, 0, e * 0.28);
      B.add('Body', P.rust, moved(rodZ(0.06, 0.06, 0.5, 14, 0.01), e * 0.2, 0.42, -0.02, -0.5));
    }
  }
  if (V.build === 'watcher') {
    // a dish and a lamp housing over the lens
    B.add('Head', P.steel, moved(latheZ([[0, 0.02], [0.02, 0.1], [0.07, 0.17], [0.078, 0.168], [0.03, 0.09], [0.012, 0.0]], 24), 0, 0.24, -0.06, -0.5));
    B.add('Head', P.bright, moved(rodZ(0.006, 0.006, 0.13, 6, 0.001), 0, 0.29, 0.0, -0.5));
    B.add('Head', P.frame, moved(tubeZ(0.115, 0.09, 0.16, 24, 0.006), 0, -0.015, 0.44));
    for (const e of [-1, 1]) B.plate('Body', trim, [[0.3, 0.2], [-0.2, 0.26], [-0.3, 0.02], [0.1, -0.16]], 0.02, e * 0.2, 0, 0, 0, 0, e * 0.3);
  }
  if (V.build === 'king') {
    antlers(B, 2.6);
    sapling(B, D.body[1] * 0.56, -0.45, 1.5);
    for (const e of [-1, 1]) {
      B.plate('Body', shell, [[0.95, 0.5], [0.1, 0.62], [0.0, 0.1], [0.4, -0.2], [0.9, 0.0]], 0.07, e * 0.5, 0.02, 0, 0, 0, e * 0.26);
      B.plate('Rump', shell, [[-0.1, 0.55], [-0.85, 0.5], [-0.95, 0.1], [-0.5, -0.16], [-0.1, 0.0]], 0.06, e * 0.46, 0.02, 0, 0, 0, e * 0.22);
      for (let i = 0; i < 9; i++) {
        const z = 0.8 - i * 0.2;
        const len = rng.range(0.25, 0.6);
        for (let j = 0; j < 6; j++) {
          const g = new THREE.CircleGeometry(0.042, 5);
          g.scale(0.8, 1.2, 1);
          const ry = (e * Math.PI) / 2 + rng.signed() * 0.6;
          B.add(z > -0.1 ? 'Body' : 'Rump', j % 2 ? P.leaf : P.leaf2, moved(g, e * (0.6 + rng.float() * 0.03), 0.42 - (len * j) / 6, z + rng.signed() * 0.06, -0.2, ry));
        }
      }
    }
  }

  const geometry = B.build();
  return { geometry, reach, build: D, stats: { vertices: geometry.getAttribute('position').count, triangles: geometry.getIndex().count / 3 } };
}

/** Bones sit flat under one root: the walker writes every one of them itself. */
export function machineSkeleton() {
  const root = new THREE.Group();
  const bones = BONES.map((n) => {
    const b = new THREE.Bone();
    b.name = n;
    root.add(b);
    return b;
  });
  return { bones, root, skeleton: new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())) };
}

/** Where rounds land: part, from, to, radius (at size 1), damage. */
export function machineHitboxes(V) {
  const D = BUILDS[V.build];
  const [w, h] = D.body;
  const r = Math.max(w, h) * 0.5;
  const thin = { strider: 0.085, hound: 0.06, bull: 0.12, watcher: 0.085, king: 0.17 }[V.build];
  return [
    ['head', 'Lens', 'LensBack', { strider: 0.135, hound: 0.12, bull: 0.15, watcher: 0.17, king: 0.28 }[V.build], 3.6],
    ['head', 'Cell', 'CellBack', w * 0.33, 3],
    ['torso', 'Chest', 'Waist', r, V.build === 'bull' ? 0.7 : 1],
    ['torso', 'Waist', 'Haunch', r * 0.94, 1],
    ['arm', 'NeckLow', 'NeckTop', thin, 0.9],
    ...LEGS.flatMap((n) => [
      ['leg', `Upper${n}`, `Lower${n}`, thin * 1.15, 0.6],
      ['leg', `Lower${n}`, `Foot${n}`, thin, 0.6],
    ]),
  ];
}

/* -------------------------------------------------------------------------- */
/*  walking                                                                   */
/* -------------------------------------------------------------------------- */

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => t * t * (3 - 2 * t);
const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
/** When in the step each leg lifts: walking one at a time, running in pairs. */
const WALK = [0, 0.5, 0.75, 0.25];
const TROT = [0, 0.5, 0.5, 0];
const BOUND = [0.02, 0.14, 0.52, 0.62];

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _e = new THREE.Euler();

export class Walker {
  constructor(bones, opts) {
    this.bones = bones;
    this.D = opts.build;
    this.kind = opts.kind;
    this.reach = opts.reach;
    this.rng = opts.rng;
    this.probe = opts.probe;
    this.group = opts.group;
    this.onStep = opts.onStep ?? null;
    this.enabled = true;
    this.reloading = false;
    this.vaulting = false;
    this.state = { speed: 0, crouch: false, aimTarget: null, lookTarget: null, aimWeight: 0, suppress: 0, calm: true };
    this.muzzleWorld = new THREE.Vector3();
    this.muzzleDir = new THREE.Vector3(0, 0, 1);
    this.ejectWorld = new THREE.Vector3();

    this.phase = this.rng.float();
    this.gait = 0; // 0 walk .. 1 trot
    this.height = 0;
    this.pitch = 0;
    this.roll = 0;
    this.flex = 0;
    this.kick = new THREE.Vector3(); // pitch, roll, back
    this.kickV = new THREE.Vector3();
    this.headYaw = 0;
    this.headPitch = 0;
    this.headAimYaw = 0;
    this.headAimPitch = 0;
    this.scanWait = 0;
    this.gunYaw = 0;
    this.gunPitch = 0;
    this.recoil = 0;
    this.twitch = 0;
    this.lunge = 0;
    this.rise = 1; // 0 folded on the ground .. 1 standing
    this.dead = 0;
    this.drop = 0;
    this.dropV = 0;
    this.deadRoll = 0;
    this._reload = 0;
    this._vault = 0;
    this._yaw = 0;
    this._at = new THREE.Vector3();
    this._vel = new THREE.Vector3();
    this._fresh = true;
    this.points = new Map();
    for (const n of ['Lens', 'LensBack', 'Cell', 'CellBack', 'Chest', 'Waist', 'Haunch', 'NeckLow', 'NeckTop', 'Head', 'Body']) this.points.set(n, new THREE.Vector3());
    this.feet = LEGS.map((n, i) => {
      for (const p of ['Upper', 'Lower', 'Foot', 'Toe']) this.points.set(p + n, new THREE.Vector3());
      return {
        n,
        side: i % 2 ? -1 : 1,
        hind: i > 1,
        at: new THREE.Vector3(),
        from: new THREE.Vector3(),
        swing: false,
        t: 0,
        own: 0,
        ground: 0,
        probed: false,
      };
    });
  }

  setState(s) {
    Object.assign(this.state, s);
  }

  fire(power = 1) {
    this.recoil = Math.min(1.4, this.recoil + 0.7 * power);
    this.kickV.x -= (0.5 * power) / this.D.weight;
  }

  /** A blow with the head: down, forward, up. */
  strike() {
    this.lunge = 1;
  }

  hit(region, side, power = 1) {
    const k = power / this.D.weight;
    this.kickV.y += side * 1.9 * k;
    this.kickV.x += (region === 'head' ? -2 : 0.8) * k;
    this.kickV.z -= 1.2 * k;
    this.twitch = Math.min(1, this.twitch + 0.6 * power);
  }

  reload(time) {
    this.reloading = true;
    this._reload = time;
  }

  vault(time) {
    this.vaulting = true;
    this._vault = time;
  }

  turn() {}

  /** Named point on the machine, in the world. */
  bonePos(name, out) {
    const p = this.points.get(name);
    return p ? out.copy(p) : out.copy(this.points.get('Body'));
  }

  die(side = 1) {
    this.enabled = false;
    this.dead = 1e-4;
    this.deadRoll = side * this.rng.range(0.12, 0.42);
    this.deadPitch = this.rng.range(-0.1, 0.16);
    this.dropV = 0;
  }

  _home(f, out, yaw) {
    const D = this.D;
    const spread = this.state.crouch ? 1.16 : 1;
    const x = f.side * (D.wide + 0.055 * D.hip) * spread;
    const z = f.hind ? -D.half * 1.02 : D.half * 0.98;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return out.set(this._at.x + x * c + z * s, this._at.y, this._at.z - x * s + z * c);
  }

  _ground(x, z, out) {
    const p = (this._p ??= { y: 0 });
    if (this.quiet || !this.probe?.(x, z, this._at.y + 1.1, p)) return out;
    return Math.abs(p.y - this._at.y) < 1.1 ? p.y : out;
  }

  update(dt, now) {
    const D = this.D;
    const st = this.state;
    const pos = this.group.position;
    const yaw = this.group.rotation.y;
    if (dt <= 0) dt = 1e-3;

    if (this._fresh || pos.distanceToSquared(this._at) > 9) {
      this._at.copy(pos);
      this._yaw = yaw;
      for (const f of this.feet) {
        this._home(f, f.at, yaw);
        f.at.y = this._ground(f.at.x, f.at.z, pos.y);
        f.swing = false;
      }
      this._vel.set(0, 0, 0);
      this._fresh = false;
      this._body = pos.y;
    }
    _a.copy(pos).sub(this._at).multiplyScalar(1 / dt);
    _a.y = 0;
    this._vel.lerp(_a, Math.min(1, dt * 12));
    const spin = wrap(yaw - this._yaw) / dt;
    this._at.copy(pos);
    this._yaw = yaw;

    if (this.reloading && (this._reload -= dt) <= 0) this.reloading = false;
    if (this.vaulting && (this._vault -= dt) <= 0) this.vaulting = false;

    if (this.dead > 0) this._fall(dt);
    else this._step(dt, yaw, spin);
    this._pose(dt, now, yaw);
  }

  /** Feet: planted ones stay where they are, one or two at a time move on. */
  _step(dt, yaw, spin) {
    const D = this.D;
    const v = this._vel.length();
    const fast = this.kind === 'hound' ? 3.2 : 2.6;
    this.gait += ((v > fast * 0.62 ? 1 : 0) - this.gait) * Math.min(1, dt * 4);
    const order = this.gait < 0.5 ? WALK : this.kind === 'hound' && v > 3 ? BOUND : TROT;
    const part = this.gait < 0.5 ? 0.28 : 0.44; // share of a step a foot is up
    const stride = D.stride * (this.gait < 0.5 ? 0.62 : 0.5 + Math.min(0.9, v * 0.13));
    const freq = Math.max(v / stride, 0.001);
    const walking = v > 0.22;
    if (walking) this.phase = (this.phase + freq * dt) % 1;

    let lifted = 0;
    for (const f of this.feet) if (f.swing) lifted++;
    for (let i = 0; i < 4; i++) {
      const f = this.feet[i];
      const home = this._home(f, _b, yaw);
      const off = Math.hypot(f.at.x - home.x, f.at.z - home.z);
      if (this.vaulting) {
        f.at.x += (home.x - f.at.x) * Math.min(1, dt * 14);
        f.at.z += (home.z - f.at.z) * Math.min(1, dt * 14);
        f.at.y += (this._at.y + (f.hind ? 0.05 : 0.2) - f.at.y) * Math.min(1, dt * 14);
        f.ground = this._at.y;
        f.swing = false;
        continue;
      }
      if (!f.swing) {
        const p = (this.phase + order[i]) % 1;
        const due = walking ? p < part : off > 0.13 * D.hip && lifted < (Math.abs(spin) > 1.5 ? 2 : 1);
        if (due || off > D.stride * 0.95) {
          f.swing = true;
          f.walk = walking;
          f.t = walking ? clamp(p / part, 0, 0.4) : 0;
          f.own = walking ? part / freq : 0.26 + 0.05 * D.hip;
          f.own = Math.min(f.own, 0.5);
          f.from.copy(f.at);
          f.ground = this._at.y;
          f.probed = false;
          lifted++;
        }
      }
      if (f.swing) {
        f.t += dt / f.own;
        const t = Math.min(1, f.t);
        // land ahead of the hip by half of what the body covers until the next lift
        const lead = (1 - t) * f.own + (walking ? ((1 - part) / freq) * 0.5 : 0);
        const turnBy = clamp(spin * lead, -0.5, 0.5);
        this._home(f, home, yaw + turnBy);
        home.x += this._vel.x * lead;
        home.z += this._vel.z * lead;
        if (!f.probed) {
          f.ground = this._ground(home.x, home.z, this._at.y);
          f.probed = true;
        }
        const e = ease(t);
        f.at.x = f.from.x + (home.x - f.from.x) * e;
        f.at.z = f.from.z + (home.z - f.from.z) * e;
        const lift = D.lift * (0.55 + Math.min(0.8, v * 0.16));
        f.at.y = f.from.y + (f.ground - f.from.y) * e + Math.sin(Math.PI * Math.min(1, t * 1.05)) * lift * (t < 0.95 ? 1 : 0.6);
        if (f.t >= 1) {
          f.swing = false;
          f.at.y = f.ground;
          this.kickV.x += (f.hind ? 0.1 : -0.1) * Math.min(1.5, v * 0.5);
          this.onStep?.(f.at, v);
        }
      }
    }
  }

  /** Power gone: legs fold, the body drops, bounces once and leans over. */
  _fall(dt) {
    this.dead += dt;
    const D = this.D;
    const floor = D.hip - D.body[1] * 0.42;
    this.dropV += 9 * dt * clamp(this.dead * 2.4, 0.15, 1);
    this.drop += this.dropV * dt;
    if (this.drop > floor) {
      this.drop = floor;
      if (this.dropV > 1.2) this.onStep?.(this.points.get('Body'), 9);
      this.dropV *= -0.22;
      if (Math.abs(this.dropV) < 0.3) this.dropV = 0;
    }
    const k = Math.min(1, dt * 5);
    for (const f of this.feet) {
      this._home(f, _b, this._yaw);
      const out = 1.35 + (f.hind ? 0.15 : 0);
      _b.x += (_b.x - this._at.x) * (out - 1);
      _b.z += (_b.z - this._at.z) * (out - 1);
      f.at.x += (_b.x - f.at.x) * k * 0.6;
      f.at.z += (_b.z - f.at.z) * k * 0.6;
      f.ground = f.ground || this._at.y;
      f.at.y += (f.ground - f.at.y) * k;
    }
  }

  /** Write a bone: joint at `p`, +Z along `dir`, +Y towards `up`. */
  _bone(name, p, dir, up) {
    _z.copy(dir).normalize();
    _y.copy(up).addScaledVector(_z, -up.dot(_z));
    if (_y.lengthSq() < 1e-8) _y.set(0, 1, 0).addScaledVector(_z, -_z.y);
    _y.normalize();
    _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z);
    const b = this.bones[INDEX.get(name)];
    b.position.copy(p);
    b.quaternion.setFromRotationMatrix(_m);
    return b;
  }

  _world(name, p) {
    this.points.get(name).copy(p).applyMatrix4(this.group.matrixWorld);
  }

  _pose(dt, now, yaw) {
    const D = this.D;
    const st = this.state;
    const alive = this.dead <= 0;
    const v = this._vel.length();

    // hit and step springs
    const K = this.kick;
    const V = this.kickV;
    for (const ax of ['x', 'y', 'z']) {
      V[ax] += (-K[ax] * 95 - V[ax] * 11) * dt;
      K[ax] = clamp(K[ax] + V[ax] * dt, -0.5, 0.5);
    }
    this.recoil *= Math.exp(-dt * 13);
    this.twitch *= Math.exp(-dt * 4);
    this.lunge = Math.max(0, this.lunge - dt / 0.55);

    // the body rests on the feet
    const F = this.feet;
    let mean = 0;
    for (const f of F) mean += (f.swing ? f.ground : f.at.y) / 4;
    const y0 = clamp(mean - this._at.y, -0.6, 0.6);
    const frontY = ((F[0].swing ? F[0].ground : F[0].at.y) + (F[1].swing ? F[1].ground : F[1].at.y)) / 2;
    const hindY = ((F[2].swing ? F[2].ground : F[2].at.y) + (F[3].swing ? F[3].ground : F[3].at.y)) / 2;
    const slope = alive ? Math.atan2(hindY - frontY, D.half * 2) : 0;
    const strikeUp = this.lunge > 0 ? Math.sin((1 - this.lunge) * Math.PI) : 0;
    const low = (st.crouch ? 0.72 : 1) * (this.kind === 'hound' && v > 3 ? 0.9 : 1);
    const wantH = D.hip * low * 0.94 * (0.3 + 0.7 * ease(this.rise));
    const rate = Math.min(1, dt * 6);
    this.height += ((this.height ? wantH : wantH) - (this.height || wantH)) * rate || 0;
    if (!this.height) this.height = wantH;
    const sway = Math.sin(this.phase * Math.PI * 2);
    const breathe = Math.sin(now * 1.3 + this.phase * 7) * 0.008;
    this._yOff = (this._yOff ?? y0) + (y0 - (this._yOff ?? y0)) * rate;
    this.pitch += (slope - this.pitch) * rate;
    const bound = this.kind === 'hound' ? Math.min(1, Math.max(0, v - 3) * 0.5) : 0;
    let pitch = this.pitch + K.x * 0.5 + bound * 0.16 * Math.sin(this.phase * Math.PI * 2 + 0.6) + strikeUp * 0.2;
    let roll = K.y * 0.4 + sway * 0.022 * Math.min(1, v);
    let y = this.height + this._yOff + breathe + Math.abs(sway) * 0.025 * Math.min(1.5, v) * D.hip;
    if (!alive) {
      const t = ease(clamp(this.dead * 1.4, 0, 1));
      y -= this.drop;
      roll += this.deadRoll * t;
      pitch += this.deadPitch * t;
    }
    const zOff = K.z * 0.3 + strikeUp * 0.42 * D.half * 2;

    _q.setFromEuler(_e.set(pitch, 0, roll, 'YXZ'));
    const body = this.bones[0];
    body.position.set(0, y, zOff);
    body.quaternion.copy(_q);
    // the hind half follows a little late
    this.flex += (clamp(-(wrap(yaw - (this._lagYaw ?? yaw))) * 0.9, -0.35, 0.35) - this.flex) * Math.min(1, dt * 8);
    this._lagYaw = (this._lagYaw ?? yaw) + wrap(yaw - (this._lagYaw ?? yaw)) * Math.min(1, dt * 4);
    const rump = this.bones[1];
    rump.position.set(0, 0, 0).applyQuaternion(body.quaternion).add(body.position);
    _qi.setFromEuler(_e.set(-bound * 0.3 * Math.sin(this.phase * Math.PI * 2 + 1.4) + (alive ? 0 : -this.deadPitch * 0.8), this.flex, -roll * 0.5, 'YXZ'));
    rump.quaternion.copy(body.quaternion).multiply(_qi);

    // ---- legs --------------------------------------------------------------
    const c = Math.cos(-yaw);
    const s = Math.sin(-yaw);
    for (const f of F) {
      const half = f.hind ? rump : body;
      const hip = _a.set(f.side * D.wide, -0.04 * D.hip, (f.hind ? -1 : 1) * D.half * 0.72).applyQuaternion(half.quaternion).add(half.position);
      const dx = f.at.x - this._at.x;
      const dz = f.at.z - this._at.z;
      const toe = _b.set(dx * c + dz * s, f.at.y - this._at.y, -dx * s + dz * c);
      // the foot part stands at an angle: heel back in front, further back behind
      const tilt = f.hind ? -0.5 : -0.22;
      const liftBy = f.swing ? Math.sin(Math.PI * Math.min(1, f.t)) : 0;
      const ang = tilt - liftBy * (f.hind ? 0.5 : 0.7);
      const ankle = _c.set(toe.x * 0.97 + hip.x * 0.03, toe.y + Math.cos(ang) * D.foot, toe.z + Math.sin(ang) * D.foot);
      const footDir = (this._fd ??= new THREE.Vector3()).copy(toe).sub(ankle);
      const line = (this._ld ??= new THREE.Vector3()).copy(ankle).sub(hip);
      let d = line.length();
      const max = (D.up + D.low) * 0.995;
      if (d > max) {
        // out of reach: the foot comes along
        ankle.copy(hip).addScaledVector(line, max / d);
        line.copy(ankle).sub(hip);
        d = max;
      }
      d = Math.max(d, Math.abs(D.up - D.low) + 0.02);
      line.normalize();
      const a = (D.up * D.up - D.low * D.low + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, D.up * D.up - a * a));
      // elbows point back in front, knees point forward behind, both a bit out
      const pole = (this._pl ??= new THREE.Vector3()).set(f.side * (alive ? 0.22 : 0.9), 0.0, f.hind ? 1 : -1);
      pole.addScaledVector(line, -pole.dot(line)).normalize();
      const knee = (this._kn ??= new THREE.Vector3()).copy(hip).addScaledVector(line, a).addScaledVector(pole, h);
      const fwd = (this._fw ??= new THREE.Vector3()).copy(pole).multiplyScalar(f.hind ? 1 : -1);
      const dir = (this._dr ??= new THREE.Vector3()).copy(knee).sub(hip);
      this._bone(`Hip${f.n}`, hip, dir, fwd);
      this._bone(`Upper${f.n}`, hip, dir, fwd);
      dir.copy(ankle).sub(knee);
      this._bone(`Lower${f.n}`, knee, dir, fwd);
      this._bone(`Foot${f.n}`, ankle, footDir, fwd);
      this._world(`Upper${f.n}`, hip);
      this._world(`Lower${f.n}`, knee);
      this._world(`Foot${f.n}`, ankle);
      this._world(`Toe${f.n}`, toe);
    }

    // ---- head --------------------------------------------------------------
    const at = _a.set(...D.headAt).applyQuaternion(body.quaternion).add(body.position);
    this._world('NeckLow', at);
    let wantYaw = 0;
    let wantPitch = 0;
    const look = st.lookTarget;
    if (alive && look && !st.calm) {
      this._toLocal(look, _b, c, s).sub(at);
      wantYaw = clamp(Math.atan2(_b.x, _b.z), -1.25, 1.25);
      wantPitch = clamp(-Math.atan2(_b.y, Math.hypot(_b.x, _b.z)), -0.7, 0.75);
      this.headAimYaw = wantYaw;
      this.headAimPitch = wantPitch;
    } else if (alive) {
      // On patrol the head sweeps: look, hold, look somewhere else.
      this.scanWait -= dt;
      if (this.scanWait <= 0) {
        this.scanWait = this.rng.range(0.7, 2.2);
        this.headAimYaw = this.rng.signed() * (v > 0.3 ? 0.55 : 0.95);
        this.headAimPitch = this.rng.range(-0.1, 0.22);
      }
    } else {
      this.headAimYaw = this.deadRoll * 1.2;
      this.headAimPitch = 0.75;
    }
    const quick = Math.min(1, dt * (alive ? (st.calm ? 3.2 : 9) : 3));
    this.headYaw += (this.headAimYaw - this.headYaw) * quick;
    this.headPitch += (this.headAimPitch - this.headPitch) * quick;
    const jit = this.twitch * 0.5;
    const hy = this.headYaw + jit * Math.sin(now * 61) * 0.3;
    const hp = this.headPitch + jit * Math.sin(now * 47 + 1) * 0.3 + (this.lunge > 0 ? Math.sin((1 - this.lunge) * Math.PI * 2) * 0.55 : 0);
    // the neck takes a share, the head does the rest
    const rest = this.kind === 'watcher' ? -0.95 : this.kind === 'king' ? -0.55 : this.kind === 'bull' ? 0.05 : -0.5;
    const np = rest * (st.crouch ? 0.3 : 1) * (alive ? 1 : 0.1) + hp * 0.3 + (v > 3 ? 0.3 : 0);
    const dir = _b.set(Math.sin(hy * 0.45) * Math.cos(np), -Math.sin(np), Math.cos(hy * 0.45) * Math.cos(np));
    if (!alive) dir.applyQuaternion(body.quaternion);
    this._bone('Neck', at, dir, _c.set(0, 1, 0));
    at.addScaledVector(dir.normalize(), D.neck);
    this._world('NeckTop', at);
    dir.set(Math.sin(hy) * Math.cos(hp), -Math.sin(hp), Math.cos(hy) * Math.cos(hp));
    if (!alive) dir.applyQuaternion(body.quaternion);
    const headBone = this._bone('Head', at, dir, _c.set(Math.sin(hy) * roll * 2, 1, 0));
    this._world('Head', at);
    dir.normalize();
    const hk = this._hk ?? (this._hk = { strider: 1.15, hound: 0.86, bull: 1.35, watcher: 1.25, king: 2.5 }[this.kind]);
    _c.set(0, -0.012 * hk, 0.36 * hk).applyQuaternion(headBone.quaternion).add(at);
    this._world('Lens', _c);
    _c.addScaledVector(dir, -0.22 * hk);
    this._world('LensBack', _c);

    // ---- body points -------------------------------------------------------
    const pt = (name, half, x, yy, z) => this._world(name, _c.set(x, yy, z).applyQuaternion(half.quaternion).add(half.position));
    pt('Body', body, 0, 0, 0);
    pt('Chest', body, 0, 0, D.half * 0.72);
    pt('Waist', body, 0, 0, 0);
    pt('Haunch', rump, 0, 0, -D.half * 0.62);
    pt('Cell', rump, 0, D.body[1] * 0.06, -D.half * 1.02);
    pt('CellBack', rump, 0, D.body[1] * 0.06, -D.half * 0.9);

    // ---- gun ---------------------------------------------------------------
    const g = _a.set(...D.gunAt);
    if (this.kind === 'watcher') g.set(0.0, -0.05, 0.1);
    g.applyQuaternion(body.quaternion).add(body.position);
    let gy = 0;
    let gp = alive ? 0.12 : 0.6;
    if (alive && st.aimTarget && !st.calm) {
      this._toLocal(st.aimTarget, _b, c, s).sub(g);
      gy = Math.atan2(_b.x, _b.z);
      gp = -Math.atan2(_b.y, Math.hypot(_b.x, _b.z));
    }
    if (this.reloading) gp += 0.5;
    this.gunYaw += clamp(wrap(gy - this.gunYaw), -dt * 7, dt * 7);
    this.gunPitch += (gp - this.gunPitch) * Math.min(1, dt * 10);
    dir.set(Math.sin(this.gunYaw) * Math.cos(this.gunPitch), -Math.sin(this.gunPitch), Math.cos(this.gunYaw) * Math.cos(this.gunPitch));
    g.addScaledVector(dir, -this.recoil * 0.07 * D.hip);
    this._bone('Gun', g, dir, _c.set(0, 1, 0));
    this.ejectWorld.copy(g).applyMatrix4(this.group.matrixWorld);
    this.muzzleWorld.copy(g).addScaledVector(dir, this.reach).applyMatrix4(this.group.matrixWorld);
    if (alive && st.aimTarget) this.muzzleDir.copy(st.aimTarget).sub(this.muzzleWorld).normalize();

    // ---- tail --------------------------------------------------------------
    _c.set(0, D.body[1] * 0.36, -D.half * 0.95).applyQuaternion(rump.quaternion).add(rump.position);
    dir.set(-this.flex * 1.6 + Math.sin(now * 2.1 + this.phase) * 0.12, 0.75 - Math.min(0.5, v * 0.12) - (alive ? 0 : 0.9), -1).applyQuaternion(rump.quaternion);
    this._bone('Tail', _c, dir, _b.set(0, 1, 0));
  }

  _toLocal(p, out, c, s) {
    const dx = p.x - this._at.x;
    const dz = p.z - this._at.z;
    return out.set(dx * c + dz * s, p.y - this._at.y, -dx * s + dz * c);
  }
}
