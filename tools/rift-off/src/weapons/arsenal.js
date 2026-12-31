import * as THREE from 'three';
import { Assembly, box, blob, extrude, roundRect, latheZ, rodZ, tubeZ, ring, dome } from './geometry.js';

/**
 * The five weapons, modelled from side profiles.
 *
 * All of them are things somebody kept alive: old steel, a stock carved from
 * whatever tree was down, tape where the wood split, cord where the grip wore
 * through. The silhouette tells you which one you hold.
 *
 * Weapon space is metres: +x right, +y up, -z to the muzzle, origin at the web
 * of the shooting hand. A profile is a list of [forward, up] points.
 */

/**
 * Extrude a side profile across the gun. With `seg` of 3 or more the edges are
 * carved round: `width` is then the flat part, and the rounding comes on top.
 */
const side = (asm, mat, pts, width, o = {}) => {
  const bevel = o.bevel ?? 0.0022;
  const carved = (o.seg ?? 2) > 2;
  const g = extrude(pts, carved ? width + bevel * 2 : width, { bevel, bevelSegments: o.seg ?? 2, holes: o.holes, offset: carved ? -bevel * 0.7 : 0 });
  asm.add(g, mat, { x: o.x ?? 0, y: o.y ?? 0, z: o.z ?? 0, ry: Math.PI / 2, rx: 0 });
  g.dispose();
};
/** Same profile as a thin plate on both flanks. */
const cheeks = (asm, mat, pts, x, thick, o = {}) => {
  side(asm, mat, pts, thick, { ...o, x, bevel: o.bevel ?? 0.0014 });
  side(asm, mat, pts, thick, { ...o, x: -x, bevel: o.bevel ?? 0.0014 });
};
const put = (asm, mat, geo, t) => {
  asm.add(geo, mat, t);
  geo.dispose();
};
const bar = (asm, mat, w, h, d, t, c = 0.0012) => put(asm, mat, box(w, h, d, c, 2), t);
const pin = (asm, mat, r, x, y, z) => {
  for (const s of [-1, 1]) put(asm, mat, rodZ(r, r, 0.003, 12, 0.0006), { x: s * x, y, z, ry: Math.PI / 2 });
};

/**
 * Tape wound round a part of w by h: each turn a little wider than the part, a
 * little crooked, half over the one before it, and one loose end.
 */
function tape(asm, { y, z, w, h, turns = 4, step = 0.009, mat = 'tape', tail = 0, seed = 1 }) {
  for (let i = 0; i < turns; i++) {
    const k = Math.sin((i + seed) * 12.9898) * 43758.5453;
    const j = k - Math.floor(k);
    const g = blob(w + 0.0028 + j * 0.0014, h + 0.0028 + ((j * 7) % 1) * 0.0014, step * 1.55, Math.min(w, h) * 0.32, 4);
    put(asm, mat, g, { y, z: z - i * step, rx: (j - 0.5) * 0.12, ry: (((j * 13) % 1) - 0.5) * 0.16 });
  }
  if (tail) {
    const g = box(0.0012, 0.026, 0.0105, 0.0004, 1);
    put(asm, mat, g, { x: tail * (w / 2 + 0.0024), y: y - h / 2 - 0.006, z: z - step * (turns - 1), rx: 0.35, rz: tail * 0.3 });
  }
}

/** Cord wound tight round a grip that leans with `lean`. */
function wound(asm, { y0, y1, z0, z1, rx, rz, n, mat = 'cord' }) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const g = ring(1, 0.12, 22, 6);
    g.rotateX(Math.PI / 2);
    g.scale(rx, 0.0016 / 0.12, rz);
    put(asm, mat, g, { y: y0 + (y1 - y0) * t, z: z0 + (z1 - z0) * t, rx: 0.3 });
  }
}

/** A carved grip, a steel trigger guard, and what is wrapped around it. */
function grip(asm, { y = 0.03, z = 0.012, len = 0.098, w = 0.031, wood = 'wood', wrap = 'cord' } = {}) {
  const p = [
    [0.018, 0], [-0.026, 0.004], [-0.034, -0.012], [-0.052, -len * 0.62], [-0.064, -len], [-0.022, -len - 0.004],
    [-0.012, -len * 0.62], [0.004, -0.024],
  ];
  side(asm, wood, p, w - 0.015, { y, z, bevel: 0.0085, seg: 4 });
  bar(asm, 'steel', w * 0.8, 0.004, 0.04, { y: y - len - 0.004, z: z + 0.044, rx: 0.1 }, 0.0015);
  if (wrap) {
    wound(asm, { y0: y - 0.03, y1: y - 0.076, z0: z + 0.026, z1: z + 0.0395, rx: w * 0.5 + 0.0022, rz: 0.0215, n: 13, mat: wrap });
  }
  const guard = [[0.016, 0], [0.066, 0], [0.072, -0.01], [0.062, -0.03], [0.012, -0.034], [0.004, -0.024]];
  const inner = [[0.018, -0.003], [0.063, -0.003], [0.069, -0.011], [0.06, -0.0275], [0.014, -0.0312], [0.008, -0.022]];
  side(asm, 'steel', guard, 0.01, { y, z, bevel: 0.001, holes: [inner] });
}

/** A steel box magazine with pressed ribs, brass at the lips. Top is y = 0. */
function magazine(name, { w = 0.024, d = 0.05, len = 0.15, lean = 0.1, body = 'steel', wrap = 0, brass = true } = {}) {
  const a = new Assembly(name);
  const k = Math.tan(lean);
  const at = (t) => k * len * t;
  side(a, body, [[d / 2, 0.004], [-d / 2, 0.004], [-d / 2 + at(1), -len], [d / 2 + at(1), -len]], w, { bevel: 0.0026 });
  for (let i = 0; i < 3; i++) {
    const f = d * (-0.26 + i * 0.26);
    cheeks(a, body, [[f + 0.0028, -len * 0.14], [f - 0.0028, -len * 0.14], [f - 0.0028 + at(0.86), -len * 0.9], [f + 0.0028 + at(0.86), -len * 0.9]], w / 2 + 0.0004, 0.0014, { bevel: 0.0006 });
  }
  side(a, 'dark', [[d / 2 + at(1) + 0.003, -len + 0.002], [-d / 2 + at(1) - 0.003, -len + 0.002], [-d / 2 + at(1) - 0.003, -len - 0.006], [d / 2 + at(1) + 0.004, -len - 0.006]], w + 0.004, { bevel: 0.002 });
  if (wrap) {
    for (let i = 0; i < wrap; i++) {
      const t = 0.5 + i * 0.1;
      put(a, 'tape_dark', blob(w + 0.004, 0.0155, d + 0.004, 0.003, 3), { y: -len * t, z: -at(t), rx: 0.04 * (i % 2 ? 1 : -1) + lean * 0.4 });
    }
  }
  if (brass) {
    for (let i = 0; i < 2; i++) put(a, 'brass', rodZ(0.0052, 0.0034, d * 0.72, 12, 0.0012), { x: i ? 0.003 : -0.003, y: 0.006 - i * 0.005, z: 0 });
  }
  return { asm: a, size: { len, w, d } };
}

/** A short tube sight held on with two clamps, thin enough to see round. */
function tube(asm, { y, z, r = 0.0195, len = 0.05, railTop, bandage = true }) {
  const n = 40;
  put(asm, 'dark', latheZ([[-len / 2, r - 0.0022], [-len / 2, r], [-len / 2 + 0.006, r + 0.0012], [-len / 2 + 0.012, r], [len / 2 - 0.012, r], [len / 2 - 0.005, r + 0.0016], [len / 2, r + 0.0006], [len / 2, r - 0.0022]], n), { y, z });
  put(asm, 'optic_tube', latheZ([[len / 2, r - 0.0021], [-len / 2, r - 0.0021]], n), { y, z });
  put(asm, 'brass', tubeZ(r + 0.0022, r - 0.0004, 0.0032, n, 0.0005), { y, z: z + len * 0.2 });
  put(asm, 'glass', new THREE.CircleGeometry(r - 0.0022, n), { y, z: z - len / 2 + 0.004 });
  // windage and elevation turrets
  put(asm, 'dark', rodZ(0.0062, 0.0056, 0.01, 16, 0.001), { x: r + 0.004, y, z: z - len * 0.05, ry: Math.PI / 2 });
  put(asm, 'dark', rodZ(0.0062, 0.0056, 0.009, 16, 0.001), { y: y + r + 0.0035, z: z - len * 0.05, rx: Math.PI / 2 });
  const foot = y - r - railTop;
  bar(asm, 'steel', 0.016, foot + 0.007, len * 0.6, { y: railTop + foot / 2, z }, 0.002);
  bar(asm, 'steel', 0.028, 0.006, len * 0.72, { y: railTop + 0.002, z }, 0.002);
  if (bandage) {
    const g = tubeZ(r + 0.0026, r - 0.0004, 0.011, 30, 0.0012);
    put(asm, 'tape', g, { y, z: z - len * 0.32, ry: 0.05 });
  }
  return { center: [0, y, z], lensZ: z, apertureR: r - 0.003, tubeR: r + 0.001, len };
}

/** A ghost ring: one thin hoop at the back, a hooded post at the front. */
function ghost(asm, { y, z, r = 0.0135, railTop, front, frontTop }) {
  put(asm, 'dark', tubeZ(r + 0.0022, r, 0.006, 32, 0.0006), { y, z });
  bar(asm, 'dark', 0.012, y - r - railTop + 0.003, 0.012, { y: (y - r + railTop) / 2, z }, 0.0016);
  for (const s of [-1, 1]) side(asm, 'steel', [[0.009, 0], [-0.009, 0], [-0.006, y - railTop], [0.004, y - railTop + 0.004]], 0.0026, { x: s * (r + 0.0052), y: railTop, z, bevel: 0.0006 });
  bar(asm, 'steel', 0.034, 0.006, 0.024, { y: railTop + 0.001, z }, 0.002);
  bar(asm, 'dark', 0.0026, y - frontTop - 0.004, 0.006, { y: (y - 0.004 + frontTop) / 2, z: front }, 0.0006);
  bar(asm, 'steel', 0.012, 0.01, 0.016, { y: frontTop + 0.002, z: front }, 0.002);
  put(asm, 'brass', dome(0.0021, 12, 0.6), { y: y - 0.0045, z: front + 0.003 });
  return { center: [0, y, z], lensZ: z, apertureR: r, tubeR: r + 0.002, len: 0.006 };
}

/** Rows of the marking sheet (see materials.js). */
const MARKS = ['rifle', 'smg', 'shotgun', 'rail', 'pistol'];

/** What the owner painted on the left and right of the thing. */
function marks(asm, id, { x, y, z, w, tilt = 0 }) {
  const row = MARKS.indexOf(id);
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(w, w / 4);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / MARKS.length);
    g.rotateY((s * Math.PI) / 2);
    put(asm, 'marks', g, { x: s * x, y, z, rx: tilt });
  }
}

/** A small yellow flower with its stem pushed under the tape. */
function flower(asm, { x, y, z, s = 1, lean = 0.6 }) {
  const stem = rodZ(0.0009 * s, 0.0008 * s, 0.05 * s, 6, 0.0002);
  put(asm, 'stem', stem, { x, y, z: z + 0.012, rx: 0.25, ry: x < 0 ? -0.12 : 0.12 });
  const hx = x + (x < 0 ? -0.003 : 0.003);
  const hy = y + 0.0065;
  const hz = z - 0.013;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const p = blob(0.0042 * s, 0.0012, 0.0095 * s, 0.0005, 2);
    p.translate(0, 0, -0.0068 * s);
    p.rotateX(0.32);
    p.rotateY(a);
    p.rotateZ(x < 0 ? lean : -lean);
    put(asm, 'petal', p, { x: hx, y: hy, z: hz });
  }
  const c = dome(0.0036 * s, 12, 0.6);
  c.rotateX(-Math.PI / 2);
  c.rotateZ(x < 0 ? lean : -lean);
  put(asm, 'wood_dark', c, { x: hx, y: hy + 0.0006, z: hz });
}

const trigger = () => {
  const a = new Assembly('trigger');
  side(a, 'metal', [[0.002, 0.004], [0.007, -0.008], [0.004, -0.021], [0, -0.021], [-0.001, -0.008], [-0.005, 0.004]], 0.007, { bevel: 0.0009 });
  return a;
};

/** Parts of the interface the animation rig expects from every gun. */
function finish(id, body, moving, nodes, size, shell = { caseLen: 0.02, rimR: 0.005 }) {
  return {
    id,
    body,
    moving,
    nodes: {
      magDrop: [0, -0.4, 0.02],
      ejectDir: [0.9, 0.45, 0.2],
      sightAxis: [0, 0, -1],
      ironSight: nodes.sight,
      triggerPull: -0.34,
      ...nodes,
    },
    shell,
    magSize: size,
  };
}

const gripR = { pos: [0.024, 0.026, 0.06], finger: [-0.05, -0.4, -0.915], back: [0.97, -0.05, -0.22] };

// ----------------------------------------------------------------- Thistle --
/** A hunting rifle rebuilt so often that only the name is original. */
export function buildRifle() {
  const B = 0.07;
  const b = new Assembly('rifle-body');
  // receiver: milled steel, bluing worn through at every corner
  side(b, 'dark', [[-0.095, 0.096], [0.115, 0.096], [0.135, 0.088], [0.135, 0.044], [0.12, 0.03], [-0.07, 0.03], [-0.098, 0.046]], 0.035, { bevel: 0.0035 });
  side(b, 'steel', [[-0.088, 0.1015], [0.12, 0.1015], [0.128, 0.094], [-0.094, 0.094]], 0.029, { bevel: 0.003 });
  cheeks(b, 'steel', [[-0.03, 0.09], [0.075, 0.09], [0.075, 0.07], [0.02, 0.07], [0.012, 0.074], [-0.03, 0.074]], 0.0178, 0.0022, { bevel: 0.0007 });
  bar(b, 'cavity', 0.002, 0.013, 0.05, { x: 0.0185, y: 0.082, z: -0.04 }, 0.0006);
  for (const [f, u] of [[-0.078, 0.082], [-0.078, 0.052], [0.1, 0.052], [0.108, 0.084], [0.03, 0.042]]) pin(b, 'metal', 0.0032, 0.0178, u, -f);
  side(b, 'dark', [[0.045, 0.045], [0.112, 0.045], [0.108, 0.012], [0.05, 0.008]], 0.034, { bevel: 0.003 });
  // stock: one piece of walnut with a split that was glued, then taped
  side(b, 'wood', [[-0.07, 0.092], [-0.13, 0.09], [-0.2, 0.098], [-0.254, 0.096], [-0.262, 0.088], [-0.266, -0.022], [-0.258, -0.03], [-0.225, -0.018], [-0.13, 0.036], [-0.08, 0.044]], 0.024, { bevel: 0.0105, seg: 5 });
  side(b, 'rubber', [[-0.262, 0.094], [-0.278, 0.09], [-0.28, -0.026], [-0.264, -0.032]], 0.034, { bevel: 0.004 });
  tape(b, { y: 0.066, z: 0.146, w: 0.045, h: 0.066, turns: 4, step: 0.0125, seed: 3, tail: -1 });
  // sling loop and a strip of cloth tied to it
  put(b, 'steel', ring(0.011, 0.0016, 18, 6), { y: -0.034, z: 0.236, ry: Math.PI / 2 });
  bar(b, 'paint_red', 0.002, 0.06, 0.014, { x: -0.004, y: -0.07, z: 0.24, rx: 0.12, rz: 0.1 }, 0.0006);
  // fore-end: wood, two cooling slots, tape over the crack
  side(b, 'wood', [[0.132, 0.09], [0.35, 0.086], [0.372, 0.078], [0.376, 0.062], [0.36, 0.05], [0.24, 0.04], [0.15, 0.036], [0.132, 0.04]], 0.026, { bevel: 0.0095, seg: 5 });
  cheeks(b, 'cavity', [[0.268, 0.077], [0.335, 0.075], [0.335, 0.068], [0.268, 0.07]], 0.0224, 0.0012, { bevel: 0.0005 });
  tape(b, { y: 0.0625, z: -0.236, w: 0.045, h: 0.053, turns: 4, step: 0.0095, seed: 9, tail: -1 });
  tape(b, { y: 0.066, z: -0.352, w: 0.043, h: 0.043, turns: 2, step: 0.008, mat: 'tape_dark', seed: 4 });
  flower(b, { x: -0.0258, y: 0.076, z: -0.276, s: 1.15 });
  // gas tube, barrel, front sight, muzzle
  put(b, 'steel', rodZ(0.0068, 0.0068, 0.27, 16, 0.001), { y: 0.0965, z: -0.265 });
  put(b, 'dark', rodZ(0.0108, 0.0092, 0.2, 22, 0.001), { y: B, z: -0.455 });
  bar(b, 'steel', 0.02, 0.043, 0.022, { y: 0.082, z: -0.402 }, 0.004);
  side(b, 'dark', [[0.476, 0.078], [0.502, 0.078], [0.495, 0.112], [0.484, 0.112]], 0.005, { bevel: 0.0012 });
  put(b, 'dark', tubeZ(0.0078, 0.0056, 0.014, 20, 0.0006), { y: 0.114, z: -0.489 });
  put(b, 'steel', rodZ(0.0145, 0.0145, 0.018, 20, 0.0016), { y: B, z: -0.486 });
  put(b, 'rust', tubeZ(0.0142, 0.007, 0.05, 20, 0.0014), { y: B, z: -0.548 });
  for (let i = 0; i < 3; i++) bar(b, 'cavity', 0.03, 0.0085, 0.0048, { y: B, z: -0.535 - i * 0.0125 }, 0.0008);
  put(b, 'cavity', rodZ(0.0072, 0.0072, 0.004, 16, 0.0002), { y: B, z: -0.57 });
  marks(b, 'rifle', { x: 0.0212, y: 0.056, z: -0.006, w: 0.066 });
  grip(b);
  const optic = tube(b, { y: 0.142, z: -0.04, r: 0.0205, len: 0.056, railTop: 0.1015 });

  const m = magazine('rifle-mag', { w: 0.025, d: 0.052, len: 0.142, lean: 0.12, wrap: 3 });
  const bolt = new Assembly('rifle-bolt');
  bar(bolt, 'metal', 0.006, 0.012, 0.05, {}, 0.002);
  put(bolt, 'metal', rodZ(0.0042, 0.0042, 0.026, 12, 0.001), { x: 0.013, y: 0, z: 0.018, ry: Math.PI / 2 });
  const charging = new Assembly('rifle-charge');
  bar(charging, 'steel', 0.018, 0.0085, 0.016, {}, 0.002);
  put(charging, 'brass', rodZ(0.0058, 0.0058, 0.012, 14, 0.0016), { x: -0.012, ry: Math.PI / 2 });
  return finish(
    'rifle',
    b,
    { magazine: m.asm, bolt, charging, trigger: trigger() },
    {
      muzzle: [0, B, -0.575],
      chamber: [0, B, -0.04],
      eject: [0.024, 0.08, -0.05],
      sight: [0, 0.142, -0.04],
      gripR,
      gripL: { pos: [-0.058, 0.02, -0.195], finger: [0.45, 0.05, -0.89], back: [-0.88, -0.05, -0.45] },
      magSeat: { pos: [0, 0.016, -0.078], rot: [0, 0, 0] },
      chargeRest: { pos: [-0.026, 0.081, -0.03], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.05],
      boltRest: { pos: [0.0245, 0.08, -0.05], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.045],
      triggerPivot: { pos: [0, 0.028, -0.034], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    m.size
  );
}

// ------------------------------------------------------------------ Rattle --
/** Water pipe, a spring, a wire stock. Loud, loose and very fast. */
export function buildSmg() {
  const B = 0.066;
  const b = new Assembly('smg-body');
  // the receiver is a pipe with a cap on the end
  put(b, 'steel', rodZ(0.0205, 0.0205, 0.25, 26, 0.002), { y: 0.074, z: -0.05 });
  put(b, 'rust', rodZ(0.0232, 0.0232, 0.02, 12, 0.002), { y: 0.074, z: 0.08 });
  put(b, 'dark', rodZ(0.0228, 0.0228, 0.014, 26, 0.0018), { y: 0.074, z: -0.122 });
  bar(b, 'cavity', 0.004, 0.012, 0.045, { x: 0.0188, y: 0.078, z: -0.03 }, 0.0008);
  bar(b, 'cavity', 0.0012, 0.0052, 0.085, { x: -0.0203, y: 0.083, z: -0.03 }, 0.0004);
  side(b, 'dark', [[-0.06, 0.062], [0.105, 0.062], [0.105, 0.036], [0.09, 0.026], [-0.05, 0.026], [-0.062, 0.04]], 0.03, { bevel: 0.0035 });
  side(b, 'paint', [[-0.052, 0.058], [0.04, 0.058], [0.046, 0.042], [0.036, 0.034], [-0.046, 0.034]], 0.0336, { bevel: 0.0015 });
  for (const [f, u] of [[-0.044, 0.052], [0.034, 0.052], [-0.038, 0.038]]) pin(b, 'metal', 0.0028, 0.0172, u, -f);
  side(b, 'dark', [[0.052, 0.036], [0.1, 0.036], [0.096, 0.002], [0.056, -0.002]], 0.032, { bevel: 0.003 });
  // barrel shroud with drilled holes
  put(b, 'rust', tubeZ(0.0172, 0.0142, 0.125, 26, 0.001), { y: B, z: -0.19 });
  put(b, 'cavity', rodZ(0.0144, 0.0144, 0.12, 18, 0.001), { y: B, z: -0.19 });
  for (let i = 0; i < 5; i++) {
    for (let k = 0; k < 6; k++) {
      const a = ((k + (i % 2) * 0.5) / 6) * Math.PI * 2;
      const g = rodZ(0.0042, 0.0042, 0.0012, 10, 0.0003);
      g.rotateY(Math.PI / 2);
      g.translate(0.0172, 0, 0);
      g.rotateZ(a);
      put(b, 'cavity', g, { y: B, z: -0.146 - i * 0.021 });
    }
  }
  put(b, 'dark', rodZ(0.0098, 0.0098, 0.06, 18, 0.001), { y: B, z: -0.262 });
  put(b, 'steel', tubeZ(0.0128, 0.0062, 0.02, 18, 0.001), { y: B, z: -0.286 });
  put(b, 'cavity', rodZ(0.0064, 0.0064, 0.003, 14, 0.0002), { y: B, z: -0.295 });
  // front grip: a branch, wound with tape
  side(b, 'wood_dark', [[0.126, 0.05], [0.172, 0.052], [0.166, -0.012], [0.154, -0.028], [0.138, -0.022]], 0.02, { bevel: 0.0085, seg: 4 });
  for (let i = 0; i < 4; i++) put(b, 'tape', blob(0.0325, 0.0115, 0.0385, 0.011, 4), { y: 0.022 - i * 0.0092, z: -0.1495, rx: 0.12 * (i % 2 ? 1 : -1), rz: 0.05 });
  // stock bent from fence wire
  for (const s of [-1, 1]) {
    put(b, 'steel', rodZ(0.0036, 0.0036, 0.15, 10, 0.001), { x: s * 0.014, y: 0.072, z: 0.142 });
    put(b, 'steel', rodZ(0.0036, 0.0036, 0.14, 10, 0.001), { x: s * 0.014, y: 0.03, z: 0.146, rx: -0.24 });
  }
  side(b, 'wood', [[-0.206, 0.09], [-0.222, 0.086], [-0.222, 0.004], [-0.206, 0.0]], 0.03, { bevel: 0.005, seg: 3 });
  for (let i = 0; i < 3; i++) put(b, 'tape_dark', blob(0.038, 0.012, 0.0125, 0.004, 3), { y: 0.0715, z: 0.13 + i * 0.0105, rz: 0.04 * (i - 1) });
  marks(b, 'smg', { x: 0.0183, y: 0.0465, z: 0.004, w: 0.05 });
  grip(b, { len: 0.094, wood: 'wood_dark', wrap: 'tape' });
  const optic = ghost(b, { y: 0.128, z: 0.0, r: 0.0135, railTop: 0.093, front: -0.236, frontTop: 0.082 });
  const m = magazine('smg-mag', { w: 0.022, d: 0.034, len: 0.165, lean: 0.03, body: 'rust', wrap: 2 });
  const bolt = new Assembly('smg-bolt');
  bar(bolt, 'metal', 0.005, 0.0095, 0.036, {}, 0.002);
  const charging = new Assembly('smg-charge');
  put(charging, 'metal', rodZ(0.0042, 0.0042, 0.022, 12, 0.001), { x: -0.004, ry: Math.PI / 2 });
  put(charging, 'wood_dark', rodZ(0.0072, 0.0064, 0.012, 14, 0.002), { x: -0.016, ry: Math.PI / 2 });
  return finish(
    'smg',
    b,
    { magazine: m.asm, bolt, charging, trigger: trigger() },
    {
      muzzle: [0, B, -0.298],
      chamber: [0, B, -0.03],
      eject: [0.026, 0.078, -0.03],
      sight: [0, 0.128, 0.0],
      gripR,
      gripL: { pos: [-0.054, 0.012, -0.132], finger: [0.45, 0.05, -0.89], back: [-0.88, -0.05, -0.45] },
      magSeat: { pos: [0, 0.006, -0.076], rot: [0, 0, 0] },
      chargeRest: { pos: [-0.02, 0.083, -0.05], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.045],
      boltRest: { pos: [0.0195, 0.078, -0.03], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.035],
      triggerPivot: { pos: [0, 0.028, -0.034], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    m.size
  );
}

// ---------------------------------------------------------------- Old Door --
/** Named after what the stock was cut from. */
export function buildShotgun() {
  const B = 0.078;
  const b = new Assembly('shotgun-body');
  side(b, 'steel', [[-0.088, 0.1], [-0.06, 0.106], [0.15, 0.106], [0.165, 0.098], [0.165, 0.044], [0.09, 0.034], [0.08, 0.026], [-0.06, 0.026], [-0.09, 0.048]], 0.036, { bevel: 0.0055, seg: 3 });
  cheeks(b, 'dark', [[-0.01, 0.094], [0.075, 0.094], [0.075, 0.072], [-0.01, 0.072]], 0.0218, 0.0014, { bevel: 0.0005 });
  for (const [f, u] of [[-0.07, 0.09], [-0.066, 0.05], [0.14, 0.09], [0.14, 0.054]]) pin(b, 'metal', 0.0038, 0.0225, u, -f);
  // barrel over tube
  put(b, 'dark', tubeZ(0.0142, 0.0108, 0.33, 26, 0.0012), { y: B + 0.012, z: -0.32 });
  put(b, 'steel', rodZ(0.0125, 0.0125, 0.25, 24, 0.0014), { y: B - 0.021, z: -0.285 });
  put(b, 'rust', rodZ(0.0148, 0.0142, 0.02, 14, 0.002), { y: B - 0.021, z: -0.412 });
  put(b, 'cavity', rodZ(0.0106, 0.0106, 0.004, 18, 0.0002), { y: B + 0.012, z: -0.47 });
  bar(b, 'steel', 0.02, 0.052, 0.014, { y: B - 0.004, z: -0.392 }, 0.003);
  for (let i = 0; i < 3; i++) {
    const g = tubeZ(0.0178, 0.0138, 0.0125, 26, 0.0014);
    put(b, i === 1 ? 'tape_dark' : 'tape', g, { y: B + 0.012, z: -0.43 - i * 0.0098, ry: 0.05 * (i - 1), rx: 0.04 });
  }
  // stock: a panel door, still with some of its paint
  side(b, 'wood', [[-0.08, 0.094], [-0.13, 0.082], [-0.235, 0.08], [-0.25, 0.072], [-0.252, -0.036], [-0.24, -0.044], [-0.17, 0.012], [-0.085, 0.044]], 0.026, { bevel: 0.0105, seg: 5 });
  cheeks(b, 'paint', [[-0.165, 0.068], [-0.238, 0.066], [-0.24, -0.022], [-0.228, -0.026], [-0.182, 0.012], [-0.165, 0.024]], 0.0232, 0.0014, { bevel: 0.0006 });
  side(b, 'rubber', [[-0.25, 0.076], [-0.268, 0.072], [-0.268, -0.042], [-0.25, -0.044]], 0.038, { bevel: 0.005 });
  tape(b, { y: 0.064, z: 0.116, w: 0.0455, h: 0.052, turns: 3, step: 0.0125, seed: 6, tail: -1 });
  // spare shells in a strip of leather down the left side
  bar(b, 'rubber', 0.004, 0.03, 0.105, { x: -0.0245, y: 0.066, z: -0.052 }, 0.0014);
  for (let i = 0; i < 5; i++) {
    const z = -0.012 - i * 0.02;
    const g = rodZ(0.0074, 0.0074, 0.034, 16, 0.0012);
    put(b, 'paint_red', g, { x: -0.0315, y: 0.0725, z, rx: Math.PI / 2 });
    put(b, 'brass', rodZ(0.0082, 0.0082, 0.012, 16, 0.0012), { x: -0.0315, y: 0.0525, z, rx: Math.PI / 2 });
  }
  marks(b, 'shotgun', { x: 0.0229, y: 0.053, z: -0.034, w: 0.066 });
  grip(b, { len: 0.1, w: 0.033 });
  const optic = ghost(b, { y: 0.141, z: -0.02, r: 0.0145, railTop: 0.106, front: -0.452, frontTop: 0.104 });
  // the pump is the charging part, so it slides with the off hand
  const charging = new Assembly('shotgun-pump');
  side(charging, 'wood', [[-0.058, 0.016], [0.058, 0.016], [0.064, 0.004], [0.052, -0.02], [-0.052, -0.02], [-0.064, 0.004]], 0.03, { bevel: 0.0095, seg: 4 });
  for (let i = 0; i < 6; i++) put(charging, 'wood_dark', blob(0.0505, 0.026, 0.0062, 0.002, 2), { y: -0.004, z: -0.04 + i * 0.016 });
  const m = magazine('shotgun-mag', { w: 0.03, d: 0.07, len: 0.085, lean: 0.05, body: 'dark', wrap: 1, brass: false });
  for (let i = 0; i < 2; i++) put(m.asm, 'paint_red', rodZ(0.009, 0.009, 0.056, 14, 0.0014), { y: 0.004 - i * 0.004, z: 0 });
  const bolt = new Assembly('shotgun-bolt');
  bar(bolt, 'metal', 0.005, 0.016, 0.052, {}, 0.002);
  return finish(
    'shotgun',
    b,
    { magazine: m.asm, bolt, charging, trigger: trigger() },
    {
      muzzle: [0, B + 0.012, -0.485],
      chamber: [0, B, -0.05],
      eject: [0.03, 0.082, -0.06],
      sight: [0, 0.141, -0.02],
      gripR,
      gripL: { pos: [-0.06, 0.03, -0.24], finger: [0.45, 0.08, -0.89], back: [-0.88, -0.05, -0.45] },
      magSeat: { pos: [0, 0.03, -0.108], rot: [0, 0, 0] },
      chargeRest: { pos: [0, B - 0.024, -0.29], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.07],
      pump: true,
      boltRest: { pos: [0.0215, 0.083, -0.034], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.05],
      triggerPivot: { pos: [0, 0.028, -0.034], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    m.size,
    { caseLen: 0.05, rimR: 0.0105 }
  );
}

// ----------------------------------------------------------------- Whisper --
/** Half limb, half string: the bow leaves are a car's suspension. */
const LIMB = { z: -0.45, y: 0.082, span: 0.25, sweep: 0.09, nock: -0.13 };

function limbs(asm) {
  const { z, y, span, sweep } = LIMB;
  for (const s of [-1, 1]) {
    const N = 14;
    for (const [mat, lift, from, to, h] of [['rust', 0, 0, 1, 0.027], ['steel', -0.0052, 0, 0.72, 0.024], ['dark', -0.01, 0, 0.42, 0.021]]) {
      for (let i = 0; i < N; i++) {
        const a = from + ((to - from) * i) / N;
        const c = from + ((to - from) * (i + 1)) / N;
        const p = (t) => [span * t, sweep * t * t + lift * -1];
        const [x0, z0] = p(a);
        const [x1, z1] = p(c);
        const len = Math.hypot(x1 - x0, z1 - z0) + 0.0016;
        const g = box(len, h * (1 - 0.4 * c), 0.0052, 0.0012, 2);
        put(asm, mat, g, { x: s * ((x0 + x1) / 2), y, z: z + (z0 + z1) / 2, ry: -s * Math.atan2(z1 - z0, x1 - x0) });
      }
    }
    // tip: a wheel for the string
    put(asm, 'metal', rodZ(0.0135, 0.0135, 0.0065, 18, 0.0014), { x: s * span, y, z: z + sweep, rx: Math.PI / 2 });
    put(asm, 'brass', rodZ(0.0044, 0.0044, 0.012, 12, 0.001), { x: s * span, y, z: z + sweep, rx: Math.PI / 2 });
    for (let i = 0; i < 3; i++) put(asm, 'tape', blob(0.0125, 0.031, 0.0225, 0.004, 3), { x: s * (0.036 + i * 0.0105), y, z: z + 0.004, ry: -s * 0.06, rz: 0.06 * (i - 1) });
  }
}

/** The string from both tips to a point on the centre line. */
function string(name, nock) {
  const a = new Assembly(name);
  const { z, y, span, sweep } = LIMB;
  for (const s of [-1, 1]) {
    const dx = -s * (span - 0.012);
    const dz = nock - (z + sweep);
    const len = Math.hypot(dx, dz);
    const g = rodZ(0.0016, 0.0016, len, 8, 0.0003);
    put(a, 'cord', g, { x: s * (span - 0.012) + dx / 2, y: y + 0.004, z: z + sweep + dz / 2, ry: Math.atan2(dx, dz) });
  }
  put(a, 'tape_dark', rodZ(0.003, 0.003, 0.05, 10, 0.0008), { y: y + 0.004, z: nock, ry: Math.PI / 2 });
  return a;
}

export function buildRail() {
  const B = 0.09;
  const b = new Assembly('rail-body');
  // stock and tiller in one piece of ash
  side(b, 'wood', [[0.4, 0.078], [0.4, 0.058], [0.32, 0.044], [0.14, 0.034], [0.09, 0.028], [-0.07, 0.028], [-0.12, 0.038], [-0.2, 0.006], [-0.262, -0.026], [-0.282, -0.02], [-0.284, 0.088], [-0.272, 0.098], [-0.2, 0.096], [-0.13, 0.078], [-0.09, 0.08]], 0.023, { bevel: 0.0095, seg: 5 });
  side(b, 'rubber', [[-0.282, 0.092], [-0.298, 0.088], [-0.3, -0.02], [-0.282, -0.026]], 0.034, { bevel: 0.004 });
  // the track the bolt flies along
  for (const s of [-1, 1]) side(b, 'steel', [[-0.06, 0.086], [0.455, 0.086], [0.455, 0.074], [-0.06, 0.074]], 0.0085, { x: s * 0.0098, bevel: 0.0014 });
  side(b, 'dark', [[-0.095, 0.094], [0.02, 0.094], [0.035, 0.086], [0.035, 0.05], [-0.095, 0.05]], 0.038, { bevel: 0.0035 });
  for (const [f, u] of [[-0.08, 0.084], [-0.08, 0.06], [0.02, 0.06]]) pin(b, 'brass', 0.0036, 0.0202, u, -f);
  // riser that holds the leaves, bolted and strapped on
  side(b, 'dark', [[0.4, 0.106], [0.47, 0.1], [0.48, 0.09], [0.48, 0.066], [0.46, 0.052], [0.39, 0.048], [0.38, 0.06], [0.395, 0.09]], 0.034, { bevel: 0.004, holes: [] });
  for (const u of [0.062, 0.098]) pin(b, 'metal', 0.0042, 0.0185, u, -0.425);
  limbs(b);
  // stirrup
  put(b, 'steel', ring(0.034, 0.0036, 28, 8, Math.PI), { y: 0.074, z: -0.476, rx: -Math.PI / 2 });
  tape(b, { y: 0.058, z: -0.236, w: 0.0425, h: 0.046, turns: 4, step: 0.0105, seed: 12, tail: -1 });
  flower(b, { x: -0.0245, y: 0.066, z: -0.284, s: 1.1 });
  tape(b, { y: 0.05, z: 0.18, w: 0.0425, h: 0.09, turns: 3, step: 0.0125, seed: 2, mat: 'tape_dark' });
  marks(b, 'rail', { x: 0.0214, y: 0.0725, z: 0.034, w: 0.066 });
  grip(b);
  // the long scope
  const y = 0.158;
  put(b, 'dark', latheZ([[-0.06, 0.0205], [-0.06, 0.0245], [-0.03, 0.0245], [-0.012, 0.0175], [0.05, 0.0175], [0.066, 0.0222], [0.088, 0.0222], [0.088, 0.0202]], 40), { y, z: -0.02 });
  put(b, 'optic_tube', latheZ([[0.088, 0.0203], [-0.06, 0.0205]], 40), { y, z: -0.02 });
  put(b, 'brass', tubeZ(0.0256, 0.0236, 0.005, 36, 0.0006), { y, z: -0.052 });
  put(b, 'brass', tubeZ(0.0232, 0.0212, 0.004, 36, 0.0005), { y, z: 0.05 });
  put(b, 'glass', new THREE.CircleGeometry(0.0204, 36), { y, z: -0.076 });
  put(b, 'dark', rodZ(0.0075, 0.0066, 0.014, 18, 0.0012), { y: y + 0.0225, z: 0.0, rx: Math.PI / 2 });
  put(b, 'dark', rodZ(0.0075, 0.0066, 0.014, 18, 0.0012), { x: 0.0225, y, z: 0.0, ry: Math.PI / 2 });
  for (const z of [-0.032, 0.026]) {
    bar(b, 'steel', 0.014, y - 0.094 - 0.014, 0.013, { y: (y - 0.014 + 0.094) / 2, z }, 0.002);
    put(b, 'tape', tubeZ(0.0204, 0.017, 0.0135, 30, 0.0014), { y, z: z === 0.026 ? 0.02 : -0.018, ry: 0.05 });
  }
  const optic = { center: [0, y, 0.06], lensZ: 0.06, apertureR: 0.019, tubeR: 0.022, len: 0.14 };

  // a wooden box of bolts under the track
  const m = new Assembly('rail-mag');
  side(m, 'wood_dark', [[0.036, 0.004], [-0.036, 0.004], [-0.034, -0.058], [0.04, -0.062]], 0.03, { bevel: 0.0026 });
  bar(m, 'steel', 0.0335, 0.007, 0.079, { y: -0.016 }, 0.0014);
  bar(m, 'steel', 0.0335, 0.007, 0.081, { y: -0.048, z: -0.001 }, 0.0014);
  for (let i = 0; i < 3; i++) put(m, 'brass', rodZ(0.0036, 0.0036, 0.09, 10, 0.001), { x: -0.008 + i * 0.008, y: 0.004, z: -0.002 });

  const bolt = new Assembly('rail-bolt');
  put(bolt, 'metal', rodZ(0.0044, 0.0044, 0.03, 12, 0.001), { x: 0.012, ry: Math.PI / 2 });
  put(bolt, 'wood_dark', rodZ(0.0085, 0.0078, 0.016, 16, 0.0025), { x: 0.032, ry: Math.PI / 2 });
  const charging = new Assembly('rail-charge');
  bar(charging, 'steel', 0.016, 0.0085, 0.02, {}, 0.002);
  // the arrow on the track: ash shaft, steel head, card fletching
  const arrow = new Assembly('rail-arrow');
  const az = (LIMB.nock - 0.47) / 2;
  put(arrow, 'wood', rodZ(0.0031, 0.0031, 0.34, 12, 0.0006), { y: B, z: az });
  put(arrow, 'metal', latheZ([[0, 0], [0.004, 0.0024], [0.026, 0.0072], [0.03, 0.0044], [0.046, 0.0038], [0.046, 0]], 4), { y: B, z: -0.51 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const g = box(0.0009, 0.0105, 0.044, 0.0003, 1);
    g.translate(0, 0.0078, 0);
    g.rotateZ(a - Math.PI / 2);
    put(arrow, i ? 'tape' : 'paint_red', g, { y: B, z: -0.165 });
  }
  return finish(
    'rail',
    b,
    { magazine: m, bolt, charging, trigger: trigger(), arrow, drawn: string('rail-drawn', LIMB.nock), loose: string('rail-loose', LIMB.z + LIMB.sweep + 0.03) },
    {
      muzzle: [0, B, -0.52],
      chamber: [0, B, -0.04],
      eject: [0.028, 0.086, -0.02],
      sight: [0, y, 0.06],
      gripR,
      gripL: { pos: [-0.058, 0.03, -0.24], finger: [0.45, 0.05, -0.89], back: [-0.88, -0.05, -0.45] },
      magSeat: { pos: [0, 0.036, -0.105], rot: [0, 0, 0] },
      chargeRest: { pos: [-0.027, 0.09, -0.02], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.06],
      boltRest: { pos: [0.02, 0.08, 0.01], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.055],
      triggerPivot: { pos: [0, 0.028, -0.034], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    { len: 0.062, w: 0.03, d: 0.075 }
  );
}

// -------------------------------------------------------------------- Nail --
/** A sidearm with a tin can full of wire wool on the end of it. */
export function buildPistol() {
  const B = 0.062;
  const b = new Assembly('pistol-body');
  side(b, 'dark', [[-0.03, 0.05], [0.13, 0.05], [0.138, 0.042], [0.132, 0.03], [0.07, 0.026], [-0.026, 0.026], [-0.04, 0.036]], 0.024, { bevel: 0.0026 });
  grip(b, { y: 0.028, z: 0.006, len: 0.092, w: 0.029, wrap: 'tape' });
  put(b, 'metal', rodZ(0.0082, 0.0082, 0.04, 18, 0.001), { y: B, z: -0.15 });
  // the can
  put(b, 'rust', latheZ([[-0.052, 0.0088], [-0.05, 0.0152], [-0.044, 0.017], [0.044, 0.017], [0.05, 0.0152], [0.052, 0.0072]], 28), { y: B, z: -0.214 });
  for (let i = 0; i < 5; i++) put(b, 'tape', tubeZ(0.0192, 0.0166, 0.0132, 28, 0.0014), { y: B, z: -0.186 - i * 0.0104, ry: 0.05 * (i % 2 ? 1 : -1), rx: 0.03 });
  put(b, 'steel', tubeZ(0.0184, 0.0166, 0.006, 28, 0.0008), { y: B, z: -0.254 });
  put(b, 'cavity', rodZ(0.0068, 0.0068, 0.003, 14, 0.0002), { y: B, z: -0.2665 });
  // The slide carries the sight.
  const s = new Assembly('pistol-slide');
  side(s, 'steel', [[-0.044, 0.05], [-0.044, 0.074], [-0.03, 0.0815], [0.118, 0.0815], [0.136, 0.076], [0.14, 0.064], [0.138, 0.051]], 0.0265, { bevel: 0.003 });
  for (let i = 0; i < 6; i++) for (const x of [-1, 1]) bar(s, 'dark', 0.0016, 0.018, 0.0026, { x: x * 0.0142, y: 0.065, z: 0.035 - i * 0.0056, rx: 0.16 }, 0.0005);
  bar(s, 'cavity', 0.006, 0.012, 0.034, { x: 0.0122, y: 0.074, z: -0.05 }, 0.001);
  put(s, 'brass', rodZ(0.0044, 0.0044, 0.03, 12, 0.001), { x: 0.0086, y: 0.0735, z: -0.05 });
  const o = roundRect(0.029, 0.021, 0.006, 6);
  const inn = roundRect(0.0248, 0.0168, 0.0044, 6);
  put(s, 'dark', extrude(o, 0.007, { bevel: 0.0008, bevelSegments: 2, holes: [inn] }), { y: 0.097, z: 0.012 });
  bar(s, 'dark', 0.022, 0.007, 0.026, { y: 0.084, z: 0.01 }, 0.002);
  bar(s, 'dark', 0.0026, 0.012, 0.008, { y: 0.0865, z: -0.122 }, 0.0006);
  marks(s, 'pistol', { x: 0.0137, y: 0.0625, z: -0.09, w: 0.044 });
  const optic = { center: [0, 0.097, 0.012], lensZ: 0.012, apertureR: 0.0095, tubeR: 0.015, len: 0.01 };
  const m = magazine('pistol-mag', { w: 0.019, d: 0.032, len: 0.096, lean: -0.32 });
  return finish(
    'pistol',
    b,
    { magazine: m.asm, slide: s, trigger: trigger() },
    {
      muzzle: [0, B, -0.27],
      chamber: [0, B, -0.05],
      eject: [0.018, 0.076, -0.05],
      sight: [0, 0.097, 0.012],
      gripR: { ...gripR, pos: [0.023, 0.024, 0.055] },
      gripL: { pos: [-0.03, 0.002, 0.048], finger: [0.62, -0.32, -0.72], back: [-0.76, -0.16, -0.62] },
      magSeat: { pos: [0, 0.022, 0.024], rot: [0, 0, 0] },
      chargeRest: null,
      slideRest: { pos: [0, 0, 0], rot: [0, 0, 0] },
      slideTravel: [0, 0, 0.034],
      triggerPivot: { pos: [0, 0.027, -0.038], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    m.size
  );
}

export const BUILDERS = {
  rifle: buildRifle,
  smg: buildSmg,
  shotgun: buildShotgun,
  rail: buildRail,
  pistol: buildPistol,
};
