import * as THREE from 'three';
import { RIG, BORE_ORIGIN, BORE_DIR, GRIP_R, GRIP_L } from './rig.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, blob, latheZ, dome, extrude, rodZ, tubeZ } from '../weapons/geometry.js';

/**
 * Who walks the city.
 *
 * VARIANTS are the machines: what they are called and how they fight. Their
 * bodies are in machine.js. The rest of this file builds people, for online
 * matches.
 *
 * A person is layered clothing with salvaged plate strapped over it, modelled
 * in the rig's bind pose (facing +Z, right side at -X). Everything is one mesh
 * and one material: colour sits in the vertex colours, and `surf` carries
 * roughness, metalness and how much a vertex glows. A unit costs one draw.
 */

// Paint: colour, roughness, metalness, glow.
const PAINT = {
  suit: [[0.022, 0.025, 0.034], 0.62, 0.25, 0],
  joint: [[0.075, 0.082, 0.1], 0.34, 0.9, 0],
  gun: [[0.035, 0.04, 0.052], 0.36, 0.7, 0],
  glow: [[1, 1, 1], 0.4, 0, 1],
  soft: [[1, 1, 1], 0.4, 0, 0.32],
};

/** What each machine is, looks like and fights like. */
export const VARIANTS = {
  // The guard: patrols, keeps its distance, flanks.
  vanguard: {
    title: 'Strider', build: 'strider', mount: 'twin', shell: [0.27, 0.28, 0.22], trim: [0.36, 0.2, 0.06], moss: 0.5, gun: 'rifle',
    health: 100, damage: 9, rate: 8, burst: [3, 6], pause: [0.6, 1.5], spread: 0.034, speed: 1, style: 'cover', score: 100,
    height: 1.55, radius: 0.42, eye: 1.4,
  },
  // The hound: low, quick, no gun. It only wants to reach you.
  irregular: {
    title: 'Hound', build: 'hound', mount: 'none', shell: [0.3, 0.26, 0.19], trim: [0.1, 0.1, 0.095], moss: 0.3, gun: 'none', melee: 19,
    health: 60, damage: 0, rate: 1, burst: [1, 1], pause: [1, 1], spread: 0.05, speed: 1.42, style: 'rush', score: 120,
    height: 0.95, radius: 0.34, eye: 0.85,
  },
  // The bull: slow, plated, walks straight at you behind its ram.
  breacher: {
    title: 'Bull', build: 'bull', mount: 'wide', shell: [0.33, 0.15, 0.055], trim: [0.12, 0.115, 0.1], moss: 0.55, gun: 'shotgun', melee: 36,
    health: 270, damage: 6, pellets: 6, rate: 1.1, burst: [1, 2], pause: [0.7, 1.3], spread: 0.06, speed: 0.78, style: 'push', score: 250, stagger: 0.35,
    height: 1.75, radius: 0.5, eye: 1.3,
  },
  // The watcher: on stilts, sees far, one heavy shot at a time.
  marksman: {
    title: 'Watcher', build: 'watcher', mount: 'long', shell: [0.3, 0.32, 0.31], trim: [0.1, 0.17, 0.17], moss: 0.4, gun: 'rail',
    health: 85, damage: 34, rate: 0.7, burst: [1, 1], pause: [1.7, 2.6], spread: 0.012, speed: 0.95, style: 'far', score: 180, tell: 0.65,
    height: 2.3, radius: 0.42, eye: 2.6,
  },
  // The one that has been walking the longest.
  warden: {
    title: 'The Old King', build: 'king', mount: 'drum', shell: [0.21, 0.215, 0.17], trim: [0.2, 0.1, 0.045], moss: 1, gun: 'cannon', melee: 44,
    health: 4400, damage: 11, rate: 9, burst: [10, 18], pause: [1.1, 1.9], spread: 0.045, speed: 0.92, style: 'push', score: 2500, stagger: 0, boss: true,
    height: 3, radius: 0.62, eye: 2.9,
  },
};

/** Other people. Same frame, their own clothes; the server knows them by these ids. */
const HUMANS = {
  vanguard: { shell: [0.17, 0.16, 0.1], trim: [0.075, 0.05, 0.033], cloth: [0.085, 0.085, 0.07], bulk: 1, head: 'visor', gun: 'rifle', pack: true },
  irregular: { shell: [0.2, 0.09, 0.055], trim: [0.05, 0.045, 0.04], cloth: [0.1, 0.095, 0.085], bulk: 0.92, head: 'visor', gun: 'smg', cape: true },
  breacher: { shell: [0.11, 0.13, 0.14], trim: [0.1, 0.065, 0.04], cloth: [0.06, 0.06, 0.055], bulk: 1.08, head: 'visor', gun: 'shotgun', pack: true },
  marksman: { shell: [0.13, 0.15, 0.075], trim: [0.07, 0.075, 0.04], cloth: [0.08, 0.075, 0.055], bulk: 0.95, head: 'mono', gun: 'rail', cape: true },
};

const bind = (n) => RIG.bindPos[RIG.index(n)].clone();
const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

/** Turn a piece built along +Z so it runs from `a` towards `b`, +Y towards `face`. */
function along(geo, a, b, face = Z) {
  _z.subVectors(b, a).normalize();
  _y.copy(face).addScaledVector(_z, -face.dot(_z));
  if (_y.lengthSq() < 1e-6) _y.copy(Y).addScaledVector(_z, -_z.y);
  _y.normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z).setPosition(a);
  geo.applyMatrix4(_m);
  return geo;
}

/** An armour shell: part of a tube with rolled edges, centred on +Y. */
function shell(profile, arc, seg = 14, thick = 0.008) {
  const first = profile[0];
  const last = profile[profile.length - 1];
  const p = [[first[0] + 0.004, first[1] - thick], [first[0], first[1] - 0.003], ...profile.map(([z, r], i) => (i === 0 ? [z + 0.003, r] : i === profile.length - 1 ? [z - 0.003, r] : [z, r])), [last[0], last[1] - 0.003], [last[0] - 0.004, last[1] - thick]];
  // three starts a lathe at +Z and turns to +X; latheZ then maps that to -Y.
  return latheZ(p, seg, Math.PI - arc / 2, arc);
}

class Builder {
  constructor() {
    this.parts = [];
  }

  add(geo, paint, bones, o = {}) {
    this.parts.push({ geo, paint, bones: Array.isArray(bones) ? bones : [bones], power: o.power ?? 4 });
    return this;
  }

  build() {
    let count = 0;
    for (const p of this.parts) {
      if (p.geo.getIndex()) p.geo = p.geo.toNonIndexed();
      count += p.geo.getAttribute('position').count;
    }
    const pos = new Float32Array(count * 3);
    const nrm = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const surf = new Float32Array(count * 3);
    const si = new Uint16Array(count * 4);
    const sw = new Float32Array(count * 4);
    let o = 0;
    const w = [];
    for (const p of this.parts) {
      const gp = p.geo.getAttribute('position');
      const gn = p.geo.getAttribute('normal');
      const [c, rough, metal, glow] = p.paint;
      const ids = p.bones.map((b) => RIG.index(b));
      for (let i = 0; i < gp.count; i++, o++) {
        const x = gp.getX(i);
        const y = gp.getY(i);
        const z = gp.getZ(i);
        const ny = gn.getY(i);
        pos.set([x, y, z], o * 3);
        nrm.set([gn.getX(i), ny, gn.getZ(i)], o * 3);
        // Under-faces sit in shadow, so the shells read as separate plates.
        const shade = glow > 0 ? 1 : 0.62 + 0.38 * Math.min(1, ny * 0.7 + 0.85);
        col.set([c[0] * shade, c[1] * shade, c[2] * shade], o * 3);
        surf.set([rough, metal, glow], o * 3);
        if (ids.length === 1) {
          si[o * 4] = ids[0];
          sw[o * 4] = 1;
          continue;
        }
        w.length = 0;
        let sum = 0;
        for (const id of ids) {
          const v = 1 / (RIG.distanceToBone(id, x, y, z) ** p.power + 1e-7);
          w.push([v, id]);
        }
        w.sort((a, b) => b[0] - a[0]);
        for (let k = 0; k < Math.min(4, w.length); k++) sum += w[k][0];
        for (let k = 0; k < Math.min(4, w.length); k++) {
          si[o * 4 + k] = w[k][1];
          sw[o * 4 + k] = w[k][0] / sum;
        }
      }
      p.geo.dispose();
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
    out.computeBoundingBox();
    out.computeBoundingSphere();
    out.boundingSphere.radius *= 1.45;
    return out;
  }
}

const moved = (g, x, y, z, rx = 0, ry = 0, rz = 0) => {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
};

/** The gun, built along the bore. x right-hand side, y up, z to the muzzle. */
function buildGun(B, V, paint) {
  const z = new THREE.Vector3(...BORE_DIR).normalize();
  const x = new THREE.Vector3().crossVectors(Y, z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(...BORE_ORIGIN);
  const put = (g, p) => B.add(g.applyMatrix4(m), p, 'HandR');
  const spec = {
    rifle: { len: 0.76, w: 0.05, h: 0.085, stock: true, r: 0.014 },
    smg: { len: 0.58, w: 0.046, h: 0.08, stock: false, r: 0.014 },
    shotgun: { len: 0.72, w: 0.066, h: 0.1, stock: true, r: 0.026 },
    rail: { len: 1.12, w: 0.046, h: 0.075, stock: true, r: 0.014 },
    cannon: { len: 0.86, w: 0.12, h: 0.15, stock: false, r: 0.045 },
  }[V.gun];
  const { len, w, h, r } = spec;
  put(moved(box(w, h, 0.34, 0.012, 2), 0, -0.012, 0.3), paint.gun);
  put(moved(box(w + 0.012, h * 0.62, 0.2, 0.012, 2), 0, 0.006, 0.36), paint.shell);
  put(moved(box(w + 0.015, 0.009, 0.16, 0.002, 1), 0, 0.002, 0.37), paint.glow);
  put(moved(box(w * 0.6, 0.02, 0.24, 0.006, 2), 0, h * 0.44, 0.34), paint.gun);
  put(moved(rodZ(r, r, len - 0.44, 14, 0.002), 0, 0, 0.44 + (len - 0.44) / 2), paint.joint);
  put(moved(tubeZ(r * 1.7, r, 0.07, 14, 0.003), 0, 0, len - 0.035), paint.gun);
  put(moved(tubeZ(r * 1.8, r * 1.2, 0.012, 14, 0.001), 0, 0, len - 0.075), paint.glow);
  put(moved(box(0.03, 0.12, 0.045, 0.01, 2), 0, -0.09, 0.245, -0.25), paint.gun);
  put(moved(box(0.028, 0.15, 0.055, 0.008, 2), 0, -0.115, 0.335, 0.12), paint.shell);
  if (spec.stock) {
    put(moved(box(0.03, 0.05, 0.2, 0.01, 2), 0, -0.01, 0.06), paint.gun);
    put(moved(box(0.036, 0.13, 0.03, 0.01, 2), 0, -0.035, -0.03), paint.shell);
  }
  if (V.gun === 'rail') {
    for (const s of [-1, 1]) put(moved(box(0.01, 0.034, 0.52, 0.004, 1), s * 0.022, 0, 0.8), paint.shell);
    put(moved(rodZ(0.024, 0.024, 0.2, 16, 0.004), 0, 0.075, 0.28), paint.gun);
    put(moved(rodZ(0.019, 0.019, 0.004, 16, 0.0005), 0, 0.075, 0.383), paint.glow);
  }
  if (V.gun === 'cannon') {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      put(moved(rodZ(0.02, 0.02, 0.36, 12, 0.002), Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.66), paint.joint);
    }
  }
  const at = (px, py, pz) => {
    const v = new THREE.Vector3(px, py, pz).applyMatrix4(m);
    return [v.x, v.y, v.z];
  };
  return {
    muzzle: at(0, 0, len + 0.012),
    foregrip: GRIP_L,
    magBottom: at(0, -0.2, 0.34),
    ejection: at(-w / 2, 0.02, 0.28),
  };
}

function buildHead(B, V, paint) {
  const add = (g, p) => B.add(g, p, 'Head');
  // Skull in helmet space, then moved up: x right, y up, z forward.
  const cy = 1.672;
  const helm = dome(0.116, 24, 0.5);
  helm.rotateX(-Math.PI / 2);
  helm.scale(0.93, 1.06, 1.12);
  add(moved(helm, 0, cy + 0.012, -0.008), paint.shell);
  const band = latheZ([[-0.05, 0.098], [-0.048, 0.111], [0.016, 0.114], [0.02, 0.104]], 24);
  band.rotateX(-Math.PI / 2);
  band.scale(0.93, 1, 1.12);
  add(moved(band, 0, cy, -0.008), paint.trim);
  add(moved(blob(0.13, 0.085, 0.13, 0.035, 2), 0, cy - 0.075, 0.02), paint.suit);
  // Jaw guard and cheeks
  add(moved(box(0.09, 0.05, 0.05, 0.016, 2), 0, cy - 0.095, 0.082, 0.25), paint.shell);
  for (const s of [-1, 1]) {
    add(moved(box(0.028, 0.075, 0.1, 0.012, 2), s * 0.086, cy - 0.062, 0.03, 0.18, s * 0.2), paint.shell);
    add(moved(rodZ(0.03, 0.026, 0.024, 16, 0.005), s * 0.112, cy - 0.01, -0.012, 0, Math.PI / 2), paint.joint);
    add(moved(rodZ(0.012, 0.012, 0.028, 12, 0.001), s * 0.113, cy - 0.01, -0.012, 0, Math.PI / 2), paint.glow);
  }
  // Face plate and the light in it.
  const face = (z0, z1, r, arc) => {
    const g = shell([[z0, r], [z1, r]], arc, 18, 0.01);
    g.rotateX(-Math.PI / 2); // axis up, middle of the slice to +Z
    g.scale(0.93, 1, 1.12);
    return g;
  };
  const turn = (g) => {
    g.computeBoundingBox();
    if (g.boundingBox.max.z + g.boundingBox.min.z < 0) g.rotateY(Math.PI);
    return g;
  };
  add(moved(turn(face(-0.05, 0.05, 0.1175, 2)), 0, cy - 0.028, -0.006), paint.suit);
  if (V.head === 'visor') add(moved(turn(face(-0.013, 0.013, 0.1195, 1.75)), 0, cy - 0.012, -0.006), paint.glow);
  if (V.head === 'slot') {
    add(moved(turn(face(-0.005, 0.005, 0.1195, 1.5)), 0, cy + 0.002, -0.006), paint.glow);
    for (let i = -2; i <= 2; i++) add(moved(box(0.007, 0.04, 0.01, 0.002, 1), i * 0.019, cy - 0.052, 0.124 - Math.abs(i) * 0.004), paint.joint);
  }
  if (V.head === 'eye') {
    for (const s of [-1, 1]) add(moved(box(0.045, 0.01, 0.012, 0.003, 1), s * 0.036, cy - 0.012, 0.118, 0, s * 0.33, s * -0.45), paint.glow);
    for (const s of [-1, 0, 1]) add(moved(box(0.012, 0.03, 0.15, 0.004, 2), s * 0.045, cy + 0.12 - Math.abs(s) * 0.012, -0.07, 0.5), s ? paint.trim : paint.glow);
  }
  if (V.head === 'mono') {
    add(moved(rodZ(0.034, 0.03, 0.03, 20, 0.005), 0.018, cy - 0.014, 0.122), paint.joint);
    add(moved(rodZ(0.021, 0.021, 0.034, 20, 0.002), 0.018, cy - 0.014, 0.124), paint.glow);
    const hood = shell([[-0.12, 0.128], [0, 0.146], [0.1, 0.13]], 3.9, 20, 0.006);
    hood.rotateX(-Math.PI / 2);
    hood.computeBoundingBox();
    if (hood.boundingBox.max.z + hood.boundingBox.min.z > 0) hood.rotateY(Math.PI);
    add(moved(hood, 0, cy + 0.03, -0.012), paint.trim);
  }
  if (V.head === 'crown') {
    add(moved(turn(face(-0.006, 0.006, 0.1195, 1.9)), 0, cy + 0.004, -0.006), paint.glow);
    add(moved(box(0.012, 0.075, 0.01, 0.002, 1), 0, cy - 0.036, 0.126), paint.glow);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const h = 0.17 - i * 0.035;
        add(moved(latheZ([[0, 0.016], [h * 0.6, 0.011], [h, 0.001]], 8), s * (0.05 + i * 0.03), cy + 0.085 - i * 0.03, -0.02 - i * 0.02, -1.15, s * (0.25 + i * 0.32)), i === 0 ? paint.glow : paint.trim);
      }
    }
  }
}

/** Build one person. */
export function buildHuman(name) {
  const V = { title: '', speed: 1, scale: 1, health: 100, damage: 0, style: 'cover', score: 100, ...VARIANTS[name], ...(HUMANS[name] ?? HUMANS.vanguard), build: null };
  const k = V.bulk;
  const paint = {
    ...PAINT,
    suit: [V.cloth, 0.92, 0, 0],
    shell: [V.shell, 0.86, 0, 0],
    trim: [V.trim, 0.72, 0.02, 0],
    // straps and stitching where a plate meets the next
    soft: [[0.09, 0.058, 0.032], 0.7, 0, 0],
    strap: [[0.11, 0.075, 0.042], 0.7, 0, 0],
  };
  const lamp = paint.glow;
  paint.glow = paint.strap;
  const B = new Builder();
  const J = {};
  for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'UpperArmR', 'ForearmR', 'HandR', 'UpperArmL', 'ForearmL', 'HandL', 'UpLegR', 'LegR', 'FootR', 'ToeR', 'UpLegL', 'LegL', 'FootL', 'ToeL']) J[n] = bind(n);

  // ---- torso ---------------------------------------------------------------
  const core = [];
  const rows = [[0.86, 0.1], [0.9, 0.13], [0.97, 0.138], [1.04, 0.122], [1.1, 0.114], [1.18, 0.124], [1.28, 0.146], [1.36, 0.15], [1.42, 0.12], [1.46, 0.07], [1.5, 0.056], [1.6, 0.052]];
  for (let i = 0; i < rows.length; i++) {
    core.push([rows[i][0], rows[i][1] * (rows[i][0] < 1.45 ? 0.5 + 0.5 * k : 1)]);
    if (i < rows.length - 1 && rows[i][0] >= 0.97 && rows[i][0] < 1.28) {
      const m = (rows[i][0] + rows[i + 1][0]) / 2;
      core.push([m, ((rows[i][1] + rows[i + 1][1]) / 2) * 0.93]);
    }
  }
  const t = latheZ(core, 26);
  t.rotateX(-Math.PI / 2);
  t.scale(1.14, 1, 0.84);
  // latheZ ran the axis along +Z; after the turn it is +Y.
  B.add(t, paint.suit, ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'ClavicleR', 'ClavicleL'], { power: 3.2 });

  const wrap = (profile, arc, paintKey, bones, front, o = {}) => {
    const g = shell(profile, arc, 18, o.thick ?? 0.014);
    g.rotateX(-Math.PI / 2);
    g.computeBoundingBox();
    const isFront = g.boundingBox.max.z + g.boundingBox.min.z > 0;
    if (isFront !== front) g.rotateY(Math.PI);
    g.scale(1.14 * (o.sx ?? 1), 1, 0.84 * (o.sz ?? 1));
    g.translate(0, 0, o.z ?? 0);
    B.add(g, paint[paintKey], bones);
  };
  const c = 0.5 + 0.5 * k;
  // Chest in two halves with a light in the split, collar, back plate, belly bands.
  wrap([[1.215, 0.146 * c], [1.25, 0.166 * c], [1.36, 0.173 * c], [1.425, 0.148 * c]], 2.05, 'shell', ['Spine2'], true, { z: 0.006 });
  wrap([[1.23, 0.15 * c], [1.36, 0.172 * c], [1.44, 0.146 * c]], 2.3, 'shell', ['Spine2'], false, { z: -0.004 });
  wrap([[1.435, 0.122 * c], [1.475, 0.116], [1.505, 0.1]], 5.6, 'trim', ['Spine2'], false, { thick: 0.02 });
  for (let i = 0; i < 3; i++) {
    const y = 1.055 + i * 0.05;
    wrap([[y, (0.128 + i * 0.006) * c], [y + 0.04, (0.133 + i * 0.007) * c]], 1.7 + i * 0.1, i === 1 ? 'trim' : 'shell', [['Spine', 'Spine', 'Spine1'][i]], true);
  }
  wrap([[0.965, 0.143 * c], [1.03, 0.137 * c]], 6.2, 'trim', ['Hips'], true);
  wrap([[0.86, 0.09 * c], [0.965, 0.148 * c]], 1.1, 'shell', ['Hips'], true, { z: 0.012 });
  const chestZ = 0.173 * c * 0.84 + 0.008;
  B.add(moved(rodZ(0.034, 0.03, 0.02, 6, 0.004), 0, 1.335, chestZ), paint.joint, 'Spine2');
  B.add(moved(rodZ(0.021, 0.021, 0.024, 6, 0.002), 0, 1.335, chestZ + 0.002), lamp, 'Spine2');
  for (const s of [-1, 1]) {
    B.add(moved(box(0.07, 0.006, 0.01, 0.002, 1), s * 0.074 * c, 1.352, chestZ - 0.014 * c, 0, s * 0.42, s * 0.22), paint.glow, 'Spine2');
    B.add(moved(box(0.05, 0.045, 0.035, 0.01, 2), s * 0.088 * c, 1.265, chestZ - 0.022 * c, 0, s * 0.5), paint.trim, 'Spine2');
  }
  B.add(moved(box(0.05, 0.026, 0.02, 0.006, 2), 0, 0.998, 0.12 * c), paint.joint, 'Hips');
  // spine lights
  for (let i = 0; i < 5; i++) B.add(moved(box(0.03, 0.012, 0.014, 0.003, 1), 0, 1.03 + i * 0.042, -0.1 * c - i * 0.004), i % 2 ? paint.joint : paint.glow, i < 2 ? 'Spine' : 'Spine1');
  if (V.pack) {
    B.add(moved(box(0.2 * k, 0.22, 0.09, 0.022, 2), 0, 1.31, -0.175 * c), paint.trim, 'Spine2');
    for (const s of [-1, 1]) {
      B.add(moved(rodZ(0.032, 0.032, 0.23, 16, 0.01), s * 0.075 * k, 1.31, -0.225 * c, Math.PI / 2), paint.shell, 'Spine2');
      B.add(moved(rodZ(0.0335, 0.0335, 0.03, 16, 0.002), s * 0.075 * k, 1.35, -0.225 * c, Math.PI / 2), paint.glow, 'Spine2');
    }
  }
  if (V.cape) {
    const cape = shell([[0.72, 0.21], [1.0, 0.19], [1.3, 0.185], [1.45, 0.13]], 2.4, 16, 0.006);
    cape.rotateX(-Math.PI / 2);
    cape.computeBoundingBox();
    if (cape.boundingBox.max.z + cape.boundingBox.min.z > 0) cape.rotateY(Math.PI);
    B.add(cape, paint.trim, ['Spine2', 'Spine1', 'Hips']);
  }

  // ---- arms ----------------------------------------------------------------
  for (const s of ['R', 'L']) {
    const sx = s === 'R' ? -1 : 1;
    const sh = J[`UpperArm${s}`];
    const el = J[`Forearm${s}`];
    const wr = J[`Hand${s}`];
    const l1 = sh.distanceTo(el);
    const l2 = el.distanceTo(wr);
    const out = new THREE.Vector3(sx, 0.25, 0);
    const ribs = (len, r0, r1) => {
      const p = [[-r0 * 0.9, 0], [-r0 * 0.6, r0 * 0.7], [0, r0]];
      for (let i = 1; i < 10; i++) p.push([(len * i) / 10, (r0 + ((r1 - r0) * i) / 10) * (i % 2 ? 0.94 : 1.02)]);
      p.push([len, r1], [len + r1 * 0.6, r1 * 0.7], [len + r1 * 0.9, 0]);
      return latheZ(p, 14);
    };
    B.add(along(ribs(l1, 0.05 * k, 0.041 * k), sh, el, out), paint.suit, [`UpperArm${s}`, `Forearm${s}`], { power: 5 });
    B.add(along(ribs(l2, 0.041 * k, 0.034 * k), el, wr, out), paint.suit, [`Forearm${s}`, `Hand${s}`], { power: 5 });
    // shoulder: a big rounded cap with a second lip under it
    const pad = V.pads ?? 1;
    const cap = dome(0.083 * pad, 20, 0.52);
    cap.scale(1, 1.18, 0.86);
    cap.translate(0, 0, 0.004);
    const up = new THREE.Vector3(sx * 1.05, 0.72, 0).normalize();
    const base = sh.clone().addScaledVector(up, -0.012);
    B.add(along(cap, base, base.clone().add(up), Z), paint.shell, [`UpperArm${s}`, `Clavicle${s}`], { power: 2 });
    const lip = latheZ([[-0.006, 0.07 * pad], [-0.004, 0.0875 * pad], [0.007, 0.0875 * pad], [0.009, 0.075 * pad]], 22);
    lip.scale(1, 1.18, 1);
    B.add(along(lip, base, base.clone().add(up), Z), paint.trim, [`UpperArm${s}`, `Clavicle${s}`], { power: 2 });
    const lit = latheZ([[0.0085, 0.084 * pad], [0.009, 0.0862 * pad], [0.0125, 0.0856 * pad], [0.013, 0.083 * pad]], 22);
    lit.scale(1, 1.18, 1);
    B.add(along(lit, base, base.clone().add(up), Z), paint.soft, [`UpperArm${s}`, `Clavicle${s}`], { power: 2 });
    B.add(along(shell([[l1 * 0.34, 0.058 * k], [l1 * 0.86, 0.053 * k]], 2.6), sh, el, out), paint.shell, `UpperArm${s}`);
    // elbow, forearm guard with a light line
    B.add(moved(blob(0.075 * k, 0.075 * k, 0.075 * k, 0.03 * k, 2), el.x, el.y, el.z), paint.joint, [`UpperArm${s}`, `Forearm${s}`]);
    B.add(along(shell([[l2 * 0.12, 0.06 * k], [l2 * 0.3, 0.062 * k], [l2 * 0.84, 0.047 * k]], 3), el, wr, out), paint.shell, `Forearm${s}`);
    const line = box(0.007, 0.004, l2 * 0.5, 0.001, 1);
    line.rotateX(0.1);
    line.translate(0, 0.0565 * k + 0.0022, l2 * 0.52);
    B.add(along(line, el, wr, out), paint.glow, `Forearm${s}`);
    if (V.blades) {
      const blade = extrude([[0, 0], [0.03, 0.055], [0.2, 0.03], [0.26, 0], [0.1, 0]], 0.006, { bevel: 0.0015 });
      blade.rotateY(-Math.PI / 2);
      blade.rotateY(Math.PI);
      blade.translate(0, 0.05, l2 * 0.75);
      B.add(along(blade, el, wr, out), paint.glow, `Forearm${s}`);
    }
    // hand
    const fwd = new THREE.Vector3(...BORE_DIR);
    const hand = blob(0.058, 0.082, 0.07, 0.02, 2);
    const palm = wr.clone().addScaledVector(out, 0.012);
    B.add(along(hand, palm, palm.clone().add(fwd), out), paint.suit, `Hand${s}`);
    const plate = blob(0.05, 0.02, 0.06, 0.008, 2);
    plate.translate(0, 0.043, -0.002);
    B.add(along(plate, palm, palm.clone().add(fwd), out), paint.shell, `Hand${s}`);
  }

  // ---- legs ----------------------------------------------------------------
  for (const s of ['R', 'L']) {
    const sx = s === 'R' ? -1 : 1;
    const hip = J[`UpLeg${s}`];
    const kn = J[`Leg${s}`];
    const an = J[`Foot${s}`];
    const l1 = hip.distanceTo(kn);
    const l2 = kn.distanceTo(an);
    const limb = latheZ([[-0.06, 0], [-0.045, 0.06 * k], [0, 0.086 * k], [l1 * 0.3, 0.083 * k], [l1 * 0.6, 0.07 * k], [l1 * 0.9, 0.058 * k], [l1 + 0.03, 0.05 * k], [l1 + 0.06, 0]], 18);
    B.add(along(limb, hip, kn), paint.suit, ['Hips', `UpLeg${s}`, `Leg${s}`], { power: 5 });
    const calf = latheZ([[-0.05, 0], [-0.03, 0.045 * k], [0, 0.056 * k], [l2 * 0.3, 0.063 * k], [l2 * 0.6, 0.05 * k], [l2 * 0.95, 0.042 * k], [l2 + 0.04, 0.03 * k], [l2 + 0.05, 0]], 16);
    B.add(along(calf, kn, an), paint.suit, [`UpLeg${s}`, `Leg${s}`, `Foot${s}`], { power: 5 });
    const outer = new THREE.Vector3(sx * 0.75, 0, 0.7).normalize();
    B.add(along(shell([[l1 * 0.12, 0.094 * k], [l1 * 0.36, 0.096 * k], [l1 * 0.74, 0.077 * k]], 2.5), hip, kn, outer), paint.shell, `UpLeg${s}`);
    const slit = box(0.006, 0.005, l1 * 0.34, 0.001, 1);
    slit.rotateX(0.07);
    slit.translate(0, 0.0925 * k + 0.002, l1 * 0.45);
    B.add(along(slit, hip, kn, outer), paint.soft, `UpLeg${s}`);
    // knee cap
    const cap = dome(0.06 * k, 16, 0.5);
    cap.scale(0.92, 1.16, 0.72);
    cap.translate(kn.x, kn.y + 0.012, kn.z + 0.028 * k);
    B.add(cap, paint.shell, [`Leg${s}`, `UpLeg${s}`]);
    B.add(moved(rodZ(0.018, 0.018, 0.012, 6, 0.003), kn.x, kn.y + 0.012, kn.z + 0.07 * k), paint.joint, [`Leg${s}`, `UpLeg${s}`]);
    // shin and calf shells
    B.add(along(shell([[l2 * 0.16, 0.067 * k], [l2 * 0.34, 0.071 * k], [l2 * 0.88, 0.054 * k]], 2.7), kn, an), paint.shell, `Leg${s}`);
    B.add(along(shell([[l2 * 0.2, 0.068 * k], [l2 * 0.36, 0.073 * k], [l2 * 0.7, 0.056 * k]], 2.1), kn, an, new THREE.Vector3(0, 0, -1)), paint.trim, `Leg${s}`);
    const shin = box(0.008, 0.005, l2 * 0.36, 0.001, 1);
    shin.rotateX(0.075);
    shin.translate(0, 0.0635 * k + 0.0015, l2 * 0.58);
    B.add(along(shin, kn, an), paint.glow, `Leg${s}`);
    // boots
    B.add(moved(blob(0.092 * k, 0.09, 0.17, 0.028, 2), an.x, 0.062, an.z + 0.02), paint.trim, `Foot${s}`);
    B.add(moved(blob(0.096 * k, 0.062, 0.1, 0.024, 2), an.x, 0.043, 0.112), paint.shell, [`Toe${s}`, `Foot${s}`]);
    B.add(moved(box(0.1 * k, 0.022, 0.28, 0.006, 2), an.x, 0.012, 0.035), paint.suit, [`Foot${s}`, `Toe${s}`]);
    B.add(moved(box(0.1 * k, 0.006, 0.1, 0.002, 1), an.x, 0.03, -0.03), paint.soft, `Foot${s}`);
  }

  buildHead(B, V, paint);
  const weapon = buildGun(B, V, paint);
  const geometry = B.build();
  return {
    geometry,
    weapon,
    variant: V,
    stats: { vertices: geometry.getAttribute('position').count, triangles: geometry.getIndex().count / 3 },
  };
}

/**
 * One material per body so each can flash, dim and vanish on its own. They all
 * share a program, so a new body never compiles anything.
 *   surf.x  roughness   surf.y  metalness
 *   surf.z  glow: above 0 in the body's own light (uGlow), below 0 in the
 *           colour painted on that part
 *   fx.x    0 solid .. 1 gone      fx.y  hit flash
 */
export function unitMaterial(glow, shared) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.name = 'unit';
  const uniforms = {
    uGlow: { value: new THREE.Color(glow) },
    uFx: { value: new THREE.Vector2(0, 0) },
    uMoss: { value: 0 },
    uTime: shared.time,
  };
  m.userData.u = uniforms;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surf;\nvarying vec3 vSurf;\nvarying vec3 vBind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;\nvBind = position + skinIndex.x * 3.7;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform vec3 uGlow;
        uniform vec2 uFx;
        uniform float uMoss;
        uniform float uTime;
        varying vec3 vSurf;
        varying vec3 vBind;
        float unitHash( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
        float unitNoise( vec3 x ) {
          vec3 i = floor( x ), f = fract( x );
          f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( mix( unitHash( i ), unitHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( unitHash( i + vec3( 0, 1, 0 ) ), unitHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                      mix( mix( unitHash( i + vec3( 0, 0, 1 ) ), unitHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( unitHash( i + vec3( 0, 1, 1 ) ), unitHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
        }`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        if ( uFx.x > 0.0 && unitHash( floor( vBind * 60.0 ) ) < uFx.x * 1.02 ) discard;
        float uRough = vSurf.x, uMetal = vSurf.y;
        {
          vec3 up = inverseTransformDirection( normalize( vNormal ), viewMatrix );
          float broad = unitNoise( vBind * 5.5 );
          float mid = unitNoise( vBind * 19.0 );
          float fine = unitNoise( vBind * 74.0 );
          vec3 c = diffuseColor.rgb;
          c *= 0.72 + 0.56 * broad;
          if ( uMetal > 0.05 && vSurf.z == 0.0 ) {
            // paint gone at the bolts and in long runs, rust under it
            float run = unitNoise( vec3( vBind.x * 26.0, vBind.y * 5.0, vBind.z * 26.0 ) );
            float bare = smoothstep( 0.56, 0.66, broad * 0.46 + mid * 0.34 + run * 0.24 + ( fine - 0.5 ) * 0.14 );
            c = mix( c, mix( vec3( 0.085, 0.036, 0.016 ), vec3( 0.2, 0.09, 0.035 ), fine ), bare * 0.86 );
            uRough = mix( uRough, 0.9, bare );
            uMetal *= 1.0 - bare * 0.75;
            uRough = clamp( uRough + ( mid - 0.5 ) * 0.16, 0.1, 1.0 );
          } else c *= 0.84 + 0.32 * fine;
          float moss = smoothstep( 0.32, 0.75, up.y + ( mid - 0.5 ) * 0.9 + ( broad - 0.5 ) * 0.9 - 0.35 + uMoss * 0.35 ) * uMoss;
          moss *= step( vSurf.z, 0.0 ) * step( 0.0, vSurf.z );
          c = mix( c, mix( vec3( 0.03, 0.045, 0.012 ), vec3( 0.12, 0.15, 0.035 ), fine * 0.6 + mid * 0.4 ), moss );
          uRough = mix( uRough, 0.95, moss );
          uMetal *= 1.0 - moss;
          diffuseColor.rgb = c;
        }`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uMetal;')
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        float facing = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
        totalEmissiveRadiance = uGlow * max( 0.0, vSurf.z ) * ( 2.4 + 5.0 * pow( facing, 3.0 ) );
        totalEmissiveRadiance += vColor * max( 0.0, - vSurf.z ) * ( 2.6 + 0.7 * sin( uTime * 2.2 ) ) * step( 0.001, dot( uGlow, vec3( 1.0 ) ) );
        totalEmissiveRadiance += vec3( 1.0, 0.82, 0.55 ) * uFx.y * ( 0.12 + pow( 1.0 - facing, 2.0 ) * 0.7 );`
      );
  };
  m.customProgramCacheKey = () => 'unit';
  return m;
}
