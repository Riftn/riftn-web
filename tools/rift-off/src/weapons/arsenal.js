import * as THREE from 'three';
import { Assembly, box, blob, extrude, roundRect, latheZ, rodZ, tubeZ, mergeAll } from './geometry.js';

/**
 * The five guns, modelled from side profiles.
 *
 * Every weapon is the same kind of object: a dark machined core, pale armour
 * shells bolted over it with a visible gap, and a coil of light that runs from
 * the cell to the muzzle. The silhouette tells you which one you hold, the
 * light tells you how it hits.
 *
 * Weapon space is metres: +x right, +y up, -z to the muzzle, origin at the web
 * of the shooting hand. A profile is a list of [forward, up] points.
 */

/** Extrude a side profile across the gun. */
const side = (asm, mat, pts, width, o = {}) => {
  const g = extrude(pts, width, { bevel: o.bevel ?? 0.0022, bevelSegments: 2, holes: o.holes });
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

/** Raked grip with a rubber back strap and a trigger guard. */
function grip(asm, { y = 0.03, z = 0.012, len = 0.098, w = 0.03, shell = 'dark' } = {}) {
  const p = [
    [0.018, 0], [-0.026, 0.004], [-0.034, -0.012], [-0.052, -len * 0.62], [-0.062, -len], [-0.022, -len - 0.004],
    [-0.012, -len * 0.62], [0.004, -0.024],
  ];
  side(asm, shell, p.map(([a, b]) => [a, b]), w, { y, z, bevel: 0.005 });
  side(asm, 'rubber', [[-0.036, -0.016], [-0.054, -len * 0.62], [-0.0635, -len * 0.94], [-0.05, -len * 0.94], [-0.041, -len * 0.6], [-0.026, -0.016]], w * 0.72, { y, z, bevel: 0.003 });
  const guard = [[0.016, 0], [0.066, 0], [0.072, -0.01], [0.062, -0.03], [0.012, -0.034], [0.004, -0.024]];
  const inner = [[0.018, -0.004], [0.062, -0.004], [0.0665, -0.011], [0.0585, -0.026], [0.015, -0.0295], [0.009, -0.022]];
  side(asm, shell, guard, 0.012, { y, z, bevel: 0.0012, holes: [inner] });
}

/** An energy cell: drops out of the well like a magazine. Top is at y = 0. */
function cell(name, glow, { w = 0.026, d = 0.05, len = 0.15, lean = 0.1 } = {}) {
  const a = new Assembly(name);
  const k = Math.tan(lean);
  const p = [[d / 2, 0.004], [-d / 2, 0.004], [-d / 2 + k * len, -len], [d / 2 + k * len, -len]];
  side(a, 'dark', p, w, { bevel: 0.003 });
  const at = (t) => k * len * t;
  side(a, 'shell', [[d / 2 + at(0.68) + 0.004, -len * 0.68], [-d / 2 + at(0.68) - 0.004, -len * 0.68], [-d / 2 + at(1) - 0.004, -len - 0.008], [d / 2 + at(1) + 0.004, -len - 0.008]], w + 0.005, { bevel: 0.003 });
  for (let i = 0; i < 4; i++) {
    const t = 0.2 + i * 0.11;
    bar(a, glow, w + 0.0012, 0.006, d * 0.62, { y: -len * t, z: -at(t) }, 0.001);
  }
  return { asm: a, size: { len, w, d } };
}

/** Open holographic sight: a frame you look through, not a pipe. */
function holo(asm, { y, z, w = 0.044, h = 0.034, accent, railTop }) {
  const outer = roundRect(w, h, 0.008, 5);
  const inner = roundRect(w - 0.0066, h - 0.0066, 0.0055, 5);
  put(asm, 'dark', extrude(outer, 0.012, { bevel: 0.0012, bevelSegments: 2, holes: [inner] }), { y, z });
  put(asm, 'glass', new THREE.PlaneGeometry(w - 0.0068, h - 0.0068), { y, z: z - 0.002 });
  bar(asm, 'shell', w * 0.62, 0.0045, 0.018, { y: y + h / 2 + 0.0012, z }, 0.0016);
  bar(asm, accent, 0.0014, h * 0.42, 0.0128, { x: w / 2 + 0.0003, y, z }, 0.0004);
  bar(asm, accent, 0.0014, h * 0.42, 0.0128, { x: -w / 2 - 0.0003, y, z }, 0.0004);
  const foot = y - h / 2 - railTop;
  bar(asm, 'dark', w * 0.7, foot + 0.004, 0.042, { y: railTop + foot / 2, z: z - 0.012 }, 0.003);
  bar(asm, 'shell', w * 0.74, 0.006, 0.024, { y: railTop + foot * 0.6, z: z - 0.016 }, 0.002);
  return { center: [0, y, z], lensZ: z, apertureR: Math.min(w, h) * 0.46, tubeR: w / 2, len: 0.012 };
}

/** Coils round the bore, brightest thing on the gun. */
function coils(asm, accent, { y, z0, z1, n, r }) {
  for (let i = 0; i < n; i++) {
    const z = z0 + ((z1 - z0) * i) / Math.max(1, n - 1);
    put(asm, accent, tubeZ(r, r - 0.003, 0.0055, 20, 0.0005), { y, z });
  }
}

function muzzle(asm, { y, z, r, len = 0.05, vents = 3, mat = 'metal' }) {
  put(asm, mat, tubeZ(r, r * 0.55, len, 20, 0.0015), { y, z: z - len / 2 });
  for (let i = 0; i < vents; i++) {
    bar(asm, 'cavity', r * 2.15, r * 0.7, 0.005, { y, z: z - len * (0.3 + 0.24 * i) }, 0.0008);
  }
  put(asm, 'cavity', rodZ(r * 0.56, r * 0.56, 0.004, 16, 0.0002), { y, z: z - len + 0.006 });
}

/** Rows of the marking sheet (see materials.js). */
const MARKS = ['rifle', 'smg', 'shotgun', 'rail', 'pistol'];
const ROWS = MARKS.length;

/** Printed markings on both flanks: name, serial and warning stripes. */
function marks(asm, id, { x, y, z, w, tilt = 0 }) {
  const row = MARKS.indexOf(id);
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(w, w / 4);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / ROWS);
    g.rotateY((s * Math.PI) / 2);
    put(asm, 'marks', g, { x: s * x, y, z, rx: tilt });
  }
}

/** Panel gaps and flush bolts on both flanks: [forward, up, length, angle]. */
function seams(asm, x, lines, bolts = []) {
  for (const s of [-1, 1]) {
    for (const [f, u, len, a = 0] of lines) bar(asm, 'cavity', 0.0012, 0.0014, len, { x: s * x, y: u, z: -f, rx: a }, 0.0003);
    for (const [f, u] of bolts) {
      put(asm, 'metal', rodZ(0.0026, 0.0026, 0.0014, 12, 0.0004), { x: s * (x + 0.0002), y: u, z: -f, ry: Math.PI / 2 });
      bar(asm, 'cavity', 0.0006, 0.0008, 0.0034, { x: s * (x + 0.0011), y: u, z: -f, rx: f * 40 }, 0.0002);
    }
  }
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

// ------------------------------------------------------------------- rifle --
export function buildRifle() {
  const B = 0.07;
  const glow = 'glow_cyan';
  const b = new Assembly('rifle-body');
  // core
  side(b, 'dark', [[-0.11, 0.094], [0.36, 0.094], [0.4, 0.078], [0.4, 0.056], [0.13, 0.044], [0.12, 0.03], [-0.07, 0.03], [-0.11, 0.05]], 0.034, { bevel: 0.004 });
  // pale shells: rear, front, and the long upper
  cheeks(b, 'shell', [[-0.1, 0.09], [0.075, 0.09], [0.095, 0.072], [0.07, 0.05], [-0.06, 0.044], [-0.1, 0.058]], 0.0185, 0.007);
  cheeks(b, 'shell', [[0.118, 0.091], [0.34, 0.091], [0.375, 0.074], [0.345, 0.062], [0.16, 0.054], [0.135, 0.064]], 0.0178, 0.0075);
  cheeks(b, glow, [[0.084, 0.088], [0.112, 0.088], [0.128, 0.066], [0.105, 0.052], [0.08, 0.052], [0.102, 0.071]], 0.0172, 0.003, { bevel: 0.0006 });
  cheeks(b, 'accent', [[0.27, 0.0885], [0.3, 0.0885], [0.312, 0.0665], [0.286, 0.0655]], 0.0216, 0.002, { bevel: 0.0005 });
  side(b, 'shell', [[-0.1, 0.098], [-0.03, 0.106], [0.3, 0.106], [0.35, 0.096], [0.35, 0.092], [-0.1, 0.092]], 0.022, { bevel: 0.003 });
  for (let i = 0; i < 7; i++) bar(b, 'dark', 0.0235, 0.005, 0.0085, { y: 0.1065, z: -0.1 - i * 0.024 }, 0.0012);
  // stock: a skeleton with a cheek rest
  side(b, 'dark', [[-0.1, 0.088], [-0.24, 0.088], [-0.262, 0.074], [-0.262, -0.012], [-0.238, -0.018], [-0.222, 0.028], [-0.1, 0.044]], 0.024, {
    bevel: 0.004,
    holes: [[[-0.125, 0.074], [-0.222, 0.074], [-0.226, 0.044], [-0.125, 0.056]]],
  });
  side(b, 'shell', [[-0.13, 0.1], [-0.235, 0.1], [-0.245, 0.084], [-0.13, 0.084]], 0.03, { bevel: 0.005 });
  side(b, 'rubber', [[-0.26, 0.08], [-0.274, 0.076], [-0.274, -0.014], [-0.26, -0.018]], 0.028, { bevel: 0.004 });
  marks(b, 'rifle', { x: 0.0223, y: 0.069, z: 0.028, w: 0.062 });
  seams(b, 0.0221, [[0.045, 0.0725, 0.038, Math.PI / 2 - 0.25], [-0.072, 0.066, 0.032, Math.PI / 2], [0.2, 0.0655, 0.1], [0.23, 0.078, 0.024, Math.PI / 2]], [[-0.088, 0.083], [-0.088, 0.063], [0.064, 0.083], [0.152, 0.083], [0.33, 0.08]]);
  grip(b);
  // mag well and hand stop
  side(b, 'dark', [[0.045, 0.045], [0.112, 0.045], [0.108, 0.012], [0.05, 0.008]], 0.036, { bevel: 0.004 });
  side(b, 'dark', [[0.27, 0.058], [0.315, 0.058], [0.302, 0.026], [0.286, 0.026]], 0.022, { bevel: 0.005 });
  // barrel
  put(b, 'metal', rodZ(0.0115, 0.0115, 0.1, 20, 0.001), { y: B, z: -0.43 });
  coils(b, glow, { y: B, z0: -0.412, z1: -0.45, n: 3, r: 0.0148 });
  muzzle(b, { y: B, z: -0.465, r: 0.017, len: 0.058 });
  const optic = holo(b, { y: 0.142, z: -0.04, accent: glow, railTop: 0.106 });
  bar(b, 'shell', 0.012, 0.018, 0.012, { y: 0.112, z: -0.3 }, 0.003);

  const m = cell('rifle-cell', glow, { w: 0.027, d: 0.052, len: 0.142, lean: 0.12 });
  const bolt = new Assembly('rifle-bolt');
  bar(bolt, 'metal', 0.006, 0.012, 0.05, {}, 0.002);
  const charging = new Assembly('rifle-charge');
  bar(charging, 'accent', 0.018, 0.0085, 0.02, {}, 0.002);
  return finish(
    'rifle',
    b,
    { magazine: m.asm, bolt, charging, trigger: trigger() },
    {
      muzzle: [0, B, -0.525],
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

// --------------------------------------------------------------------- smg --
export function buildSmg() {
  const B = 0.066;
  const glow = 'glow_magenta';
  const b = new Assembly('smg-body');
  side(b, 'dark', [[-0.075, 0.09], [0.2, 0.09], [0.232, 0.076], [0.226, 0.05], [0.1, 0.036], [0.09, 0.026], [-0.05, 0.026], [-0.078, 0.046]], 0.036, { bevel: 0.005 });
  // a single swept shell, like a wasp's back
  cheeks(b, 'accent2', [[-0.07, 0.088], [0.06, 0.088], [0.15, 0.08], [0.196, 0.066], [0.12, 0.056], [0.02, 0.05], [-0.05, 0.046], [-0.072, 0.056]], 0.0195, 0.007);
  cheeks(b, glow, [[-0.04, 0.0755], [0.06, 0.0755], [0.12, 0.0695], [0.06, 0.0705], [-0.04, 0.0705]], 0.0234, 0.0015, { bevel: 0.0004 });
  side(b, 'shell', [[-0.07, 0.094], [0, 0.103], [0.12, 0.101], [0.2, 0.09], [0.2, 0.086], [-0.07, 0.086]], 0.024, { bevel: 0.004 });
  marks(b, 'smg', { x: 0.0233, y: 0.0605, z: 0.02, w: 0.044 });
  seams(b, 0.0231, [[0.05, 0.063, 0.02, Math.PI / 2 - 0.4], [0.1, 0.0665, 0.07, 0.12]], [[-0.06, 0.082], [-0.06, 0.06], [0.13, 0.076]]);
  grip(b, { len: 0.094 });
  side(b, 'dark', [[0.052, 0.036], [0.1, 0.036], [0.096, 0.002], [0.056, -0.002]], 0.034, { bevel: 0.004 });
  side(b, 'dark', [[0.128, 0.048], [0.17, 0.05], [0.16, 0.002], [0.147, -0.004], [0.136, 0.002]], 0.024, { bevel: 0.006 });
  // folded wire stock
  for (const s of [-1, 1]) {
    bar(b, 'metal', 0.006, 0.008, 0.13, { x: s * 0.013, y: 0.07, z: 0.135 }, 0.002);
  }
  side(b, 'dark', [[-0.19, 0.084], [-0.206, 0.08], [-0.206, 0.01], [-0.19, 0.006]], 0.034, { bevel: 0.005 });
  put(b, 'metal', rodZ(0.0125, 0.0125, 0.05, 20, 0.001), { y: B, z: -0.24 });
  coils(b, glow, { y: B, z0: -0.236, z1: -0.254, n: 2, r: 0.0152 });
  muzzle(b, { y: B, z: -0.258, r: 0.0165, len: 0.036, vents: 2 });
  const optic = holo(b, { y: 0.133, z: -0.03, w: 0.038, h: 0.029, accent: glow, railTop: 0.102 });
  const m = cell('smg-cell', glow, { w: 0.024, d: 0.036, len: 0.165, lean: 0.08 });
  const bolt = new Assembly('smg-bolt');
  bar(bolt, 'metal', 0.006, 0.01, 0.034, {}, 0.002);
  const charging = new Assembly('smg-charge');
  bar(charging, 'metal', 0.02, 0.008, 0.012, {}, 0.002);
  return finish(
    'smg',
    b,
    { magazine: m.asm, bolt, charging, trigger: trigger() },
    {
      muzzle: [0, B, -0.296],
      chamber: [0, B, -0.03],
      eject: [0.026, 0.074, -0.03],
      sight: [0, 0.133, -0.03],
      gripR,
      gripL: { pos: [-0.054, 0.012, -0.132], finger: [0.45, 0.05, -0.89], back: [-0.88, -0.05, -0.45] },
      magSeat: { pos: [0, 0.006, -0.076], rot: [0, 0, 0] },
      chargeRest: { pos: [-0.026, 0.083, -0.05], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.045],
      boltRest: { pos: [0.026, 0.074, -0.03], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.035],
      triggerPivot: { pos: [0, 0.028, -0.034], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    m.size
  );
}

// ----------------------------------------------------------------- shotgun --
export function buildShotgun() {
  const B = 0.078;
  const glow = 'glow_amber';
  const b = new Assembly('shotgun-body');
  side(b, 'dark', [[-0.09, 0.104], [0.16, 0.108], [0.2, 0.1], [0.2, 0.05], [0.09, 0.034], [0.08, 0.026], [-0.06, 0.026], [-0.092, 0.05]], 0.044, { bevel: 0.006 });
  cheeks(b, 'hot', [[-0.084, 0.1], [0.11, 0.102], [0.14, 0.086], [0.1, 0.052], [-0.05, 0.044], [-0.086, 0.06]], 0.0235, 0.008);
  cheeks(b, 'dark', [[-0.02, 0.088], [0.06, 0.088], [0.074, 0.078], [0.056, 0.064], [-0.01, 0.062]], 0.0282, 0.002, { bevel: 0.0008 });
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) bar(b, glow, 0.0016, 0.013, 0.006, { x: s * 0.0298, y: 0.076, z: 0.004 - i * 0.016 }, 0.0005);
  }
  // two fat barrels, one over the other, in an octagonal jacket
  for (const [y, r] of [[B + 0.012, 0.0155], [B - 0.021, 0.0125]]) {
    put(b, 'metal', tubeZ(r, r * 0.76, 0.27, 24, 0.0015), { y, z: -0.32 });
    put(b, 'cavity', rodZ(r * 0.75, r * 0.75, 0.004, 16, 0.0002), { y, z: -0.44 });
  }
  side(b, 'hot', [[0.19, 0.114], [0.4, 0.114], [0.424, 0.102], [0.4, 0.096], [0.2, 0.096]], 0.026, { bevel: 0.004 });
  side(b, 'dark', [[0.43, 0.115], [0.458, 0.112], [0.462, 0.05], [0.44, 0.044]], 0.04, { bevel: 0.006, holes: [] });
  coils(b, glow, { y: B + 0.012, z0: -0.408, z1: -0.424, n: 2, r: 0.0182 });
  // stock
  side(b, 'dark', [[-0.085, 0.092], [-0.23, 0.078], [-0.25, 0.066], [-0.25, -0.03], [-0.22, -0.034], [-0.17, 0.02], [-0.085, 0.046]], 0.034, { bevel: 0.007 });
  side(b, 'hot', [[-0.14, 0.092], [-0.235, 0.083], [-0.238, 0.05], [-0.15, 0.062]], 0.039, { bevel: 0.005 });
  side(b, 'rubber', [[-0.248, 0.07], [-0.266, 0.066], [-0.266, -0.032], [-0.248, -0.034]], 0.036, { bevel: 0.005 });
  marks(b, 'shotgun', { x: 0.0278, y: 0.0885, z: 0.05, w: 0.036 });
  seams(b, 0.0276, [[-0.03, 0.074, 0.05, Math.PI / 2], [-0.055, 0.074, 0.05], [0.09, 0.076, 0.044, Math.PI / 2 - 0.3]], [[-0.074, 0.092], [-0.074, 0.063], [0.1, 0.094]]);
  grip(b, { len: 0.1, w: 0.032 });
  const optic = holo(b, { y: 0.146, z: -0.03, w: 0.05, h: 0.034, accent: glow, railTop: 0.106 });
  // the pump is the charging part, so it slides with the off hand
  const charging = new Assembly('shotgun-pump');
  side(charging, 'dark', [[-0.055, 0.018], [0.055, 0.018], [0.062, 0.004], [0.05, -0.02], [-0.05, -0.02], [-0.062, 0.004]], 0.046, { bevel: 0.008 });
  for (let i = 0; i < 6; i++) bar(charging, 'rubber', 0.0485, 0.024, 0.007, { y: -0.004, z: -0.04 + i * 0.016 }, 0.002);
  const m = cell('shotgun-cell', glow, { w: 0.034, d: 0.07, len: 0.085, lean: 0.05 });
  const bolt = new Assembly('shotgun-bolt');
  bar(bolt, 'metal', 0.006, 0.018, 0.05, {}, 0.002);
  return finish(
    'shotgun',
    b,
    { magazine: m.asm, bolt, charging, trigger: trigger() },
    {
      muzzle: [0, B, -0.47],
      chamber: [0, B, -0.05],
      eject: [0.03, 0.082, -0.06],
      sight: [0, 0.146, -0.03],
      gripR,
      gripL: { pos: [-0.06, 0.03, -0.24], finger: [0.45, 0.08, -0.89], back: [-0.88, -0.05, -0.45] },
      magSeat: { pos: [0, 0.03, -0.108], rot: [0, 0, 0] },
      chargeRest: { pos: [0, B - 0.024, -0.29], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.07],
      pump: true,
      boltRest: { pos: [0.0295, 0.084, -0.06], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.05],
      triggerPivot: { pos: [0, 0.028, -0.034], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    m.size,
    { caseLen: 0.05, rimR: 0.0105 }
  );
}

// -------------------------------------------------------------------- rail --
export function buildRail() {
  const B = 0.078;
  const glow = 'glow_violet';
  const b = new Assembly('rail-body');
  side(b, 'dark', [[-0.13, 0.102], [0.18, 0.102], [0.21, 0.092], [0.2, 0.05], [0.1, 0.04], [0.09, 0.028], [-0.07, 0.028], [-0.13, 0.05]], 0.036, { bevel: 0.004 });
  cheeks(b, 'shell', [[-0.12, 0.098], [0.12, 0.098], [0.165, 0.08], [0.1, 0.056], [-0.05, 0.046], [-0.12, 0.06]], 0.0195, 0.008);
  cheeks(b, glow, [[0.02, 0.083], [0.11, 0.083], [0.122, 0.077], [0.11, 0.0735], [0.02, 0.0735]], 0.024, 0.0014, { bevel: 0.0004 });
  // two rails with the charge visible between them
  for (const s of [-1, 1]) {
    side(b, 'shell', [[0.2, 0.1], [0.62, 0.094], [0.655, 0.084], [0.655, 0.072], [0.62, 0.062], [0.2, 0.056]], 0.011, { x: s * 0.0125, bevel: 0.003 });
    side(b, 'dark', [[0.24, 0.092], [0.6, 0.0875], [0.6, 0.069], [0.24, 0.064]], 0.0024, { x: s * 0.0186, bevel: 0.0007 });
    for (let i = 0; i < 6; i++) bar(b, 'metal', 0.004, 0.034 - i * 0.0012, 0.012, { x: s * 0.02, y: B, z: -0.27 - i * 0.058 }, 0.0012);
  }
  bar(b, glow, 0.007, 0.007, 0.42, { y: B, z: -0.42 }, 0.002);
  for (const z of [-0.22, -0.4, -0.58]) bar(b, 'dark', 0.032, 0.046, 0.02, { y: B, z }, 0.004);
  side(b, 'dark', [[0.64, 0.094], [0.675, 0.09], [0.675, 0.066], [0.64, 0.062]], 0.036, { bevel: 0.004, holes: [] });
  bar(b, 'cavity', 0.012, 0.01, 0.005, { y: B, z: -0.676 }, 0.001);
  side(b, 'dark', [[-0.12, 0.09], [-0.27, 0.09], [-0.292, 0.076], [-0.292, -0.02], [-0.262, -0.026], [-0.24, 0.024], [-0.12, 0.05]], 0.026, {
    bevel: 0.004,
    holes: [[[-0.14, 0.076], [-0.25, 0.076], [-0.252, 0.044], [-0.14, 0.06]]],
  });
  side(b, 'shell', [[-0.15, 0.104], [-0.26, 0.104], [-0.272, 0.086], [-0.15, 0.086]], 0.034, { bevel: 0.006 });
  side(b, 'rubber', [[-0.29, 0.084], [-0.306, 0.08], [-0.306, -0.022], [-0.29, -0.026]], 0.03, { bevel: 0.004 });
  marks(b, 'rail', { x: 0.0238, y: 0.076, z: 0.06, w: 0.07 });
  seams(b, 0.0236, [[-0.01, 0.075, 0.04, Math.PI / 2], [-0.105, 0.08, 0.032, Math.PI / 2], [0.05, 0.064, 0.09]], [[-0.112, 0.092], [-0.112, 0.064], [0.13, 0.09]]);
  grip(b);
  // a long scope with a wide, thin rim
  const y = 0.158;
  put(b, 'dark', latheZ([[-0.06, 0.0205], [-0.06, 0.0245], [-0.03, 0.0245], [-0.012, 0.0175], [0.05, 0.0175], [0.066, 0.0222], [0.088, 0.0222], [0.088, 0.0202]], 40), { y, z: -0.02 });
  put(b, 'optic_tube', latheZ([[0.088, 0.0203], [-0.06, 0.0205]], 40), { y, z: -0.02 });
  put(b, glow, tubeZ(0.0248, 0.0236, 0.003, 36, 0.0003), { y, z: -0.052 });
  put(b, 'glass', new THREE.CircleGeometry(0.0204, 36), { y, z: -0.076 });
  for (const z of [-0.035, 0.022]) bar(b, 'dark', 0.014, y - 0.1 - 0.014, 0.014, { y: (y - 0.014 + 0.1) / 2, z }, 0.002);
  const optic = { center: [0, y, 0.06], lensZ: 0.06, apertureR: 0.019, tubeR: 0.022, len: 0.14 };

  const m = cell('rail-cell', glow, { w: 0.03, d: 0.06, len: 0.1, lean: 0.06 });
  const bolt = new Assembly('rail-bolt');
  bar(bolt, 'metal', 0.02, 0.008, 0.01, {}, 0.002);
  put(bolt, 'metal', rodZ(0.007, 0.007, 0.012, 14, 0.002), { x: 0.014, ry: Math.PI / 2 });
  const charging = new Assembly('rail-charge');
  bar(charging, 'accent', 0.018, 0.0085, 0.02, {}, 0.002);
  return finish(
    'rail',
    b,
    { magazine: m.asm, bolt, charging, trigger: trigger() },
    {
      muzzle: [0, B, -0.69],
      chamber: [0, B, -0.04],
      eject: [0.028, 0.086, -0.02],
      sight: [0, y, 0.06],
      gripR,
      gripL: { pos: [-0.058, 0.03, -0.24], finger: [0.45, 0.05, -0.89], back: [-0.88, -0.05, -0.45] },
      magSeat: { pos: [0, 0.03, -0.085], rot: [0, 0, 0] },
      chargeRest: { pos: [-0.027, 0.09, -0.02], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.06],
      boltRest: { pos: [0.03, 0.088, 0.01], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.055],
      triggerPivot: { pos: [0, 0.028, -0.034], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    m.size
  );
}

// ------------------------------------------------------------------ pistol --
export function buildPistol() {
  const B = 0.062;
  const glow = 'glow_lime';
  const b = new Assembly('pistol-body');
  side(b, 'dark', [[-0.03, 0.05], [0.15, 0.05], [0.162, 0.042], [0.156, 0.03], [0.07, 0.026], [-0.026, 0.026], [-0.04, 0.036]], 0.026, { bevel: 0.003 });
  grip(b, { y: 0.028, z: 0.006, len: 0.092, w: 0.028 });
  side(b, 'shell', [[0.075, 0.032], [0.15, 0.036], [0.146, 0.02], [0.09, 0.016]], 0.024, { bevel: 0.004 });
  bar(b, glow, 0.0246, 0.0035, 0.03, { y: 0.0265, z: -0.122 }, 0.001);
  put(b, 'metal', rodZ(0.0085, 0.0085, 0.1, 18, 0.001), { y: B, z: -0.12 });
  put(b, 'cavity', rodZ(0.005, 0.005, 0.003, 14, 0.0002), { y: B, z: -0.17 });
  // The slide carries the sight.
  const s = new Assembly('pistol-slide');
  side(s, 'shell', [[-0.044, 0.05], [-0.044, 0.074], [-0.03, 0.082], [0.12, 0.082], [0.158, 0.076], [0.164, 0.062], [0.16, 0.051]], 0.0285, { bevel: 0.0035 });
  cheeks(s, 'dark', [[-0.034, 0.0765], [-0.004, 0.0765], [0.002, 0.056], [-0.034, 0.056]], 0.0145, 0.002, { bevel: 0.0006 });
  cheeks(s, glow, [[0.03, 0.068], [0.12, 0.068], [0.126, 0.064], [0.03, 0.064]], 0.0147, 0.0012, { bevel: 0.0003 });
  for (let i = 0; i < 4; i++) for (const x of [-1, 1]) bar(s, 'metal', 0.0016, 0.017, 0.003, { x: x * 0.0158, y: 0.066, z: 0.028 - i * 0.007 }, 0.0005);
  bar(s, 'cavity', 0.006, 0.012, 0.034, { x: 0.0125, y: 0.074, z: -0.05 }, 0.001);
  const o = roundRect(0.03, 0.022, 0.005, 5);
  const inn = roundRect(0.025, 0.017, 0.0035, 5);
  put(s, 'dark', extrude(o, 0.008, { bevel: 0.0009, bevelSegments: 2, holes: [inn] }), { y: 0.097, z: 0.012 });
  put(s, 'glass', new THREE.PlaneGeometry(0.0252, 0.0172), { y: 0.097, z: 0.01 });
  bar(s, 'dark', 0.024, 0.008, 0.03, { y: 0.084, z: 0.008 }, 0.002);
  marks(s, 'pistol', { x: 0.0146, y: 0.0595, z: -0.075, w: 0.03 });
  const optic = { center: [0, 0.097, 0.012], lensZ: 0.012, apertureR: 0.0095, tubeR: 0.015, len: 0.01 };
  const m = cell('pistol-cell', glow, { w: 0.021, d: 0.034, len: 0.096, lean: -0.32 });
  return finish(
    'pistol',
    b,
    { magazine: m.asm, slide: s, trigger: trigger() },
    {
      muzzle: [0, B, -0.176],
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
