/* Chartopia avatars: a small, made-in-code character anyone can dress.

   Why built in code and not loaded from a file: an online floor can hold
   sixteen people, and the shipped trader models are 1-5 MB each. This body
   is a few dozen primitive shapes, costs nothing to download, and the whole
   look travels as a dozen small numbers, so everyone sees everyone's own
   avatar the moment they walk in.

   The style follows the blocky, friendly toy look of open CC0 character sets
   (Kenney's blocky characters, Quaternius) and the classic "pick your hair,
   pick your shirt" makers, drawn from scratch here so nothing needs a licence.

   Facing: the model looks down +Z, like every other character on the floor. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isV2, cleanLook2, buildAvatar2 } from './avatar2.js?v=20261213-detail';

export const PALETTE = {
  skin: ['#ffe0c7', '#f6cfa8', '#e9b88f', '#d79e72', '#bf8456', '#a06a40', '#7d4f2c', '#5c3a20', '#3f2815', '#c9e7d9'],
  hair: ['#1c1714', '#3b2a1f', '#6b4527', '#a5652f', '#d8a656', '#f2dc9b', '#e9e5df', '#8f949c', '#c2362f', '#ff7ab8', '#5b8cff', '#36d39a'],
  cloth: ['#f4f5f7', '#1d2129', '#3a4556', '#2b62d9', '#38e0ff', '#2fe88c', '#1f7a4c', '#ffc24b', '#ff8a3d', '#ff4d6a', '#b03050', '#e879f9', '#7a5cff', '#8b6a4a', '#d9c7a3', '#6d7787'],
};

export const OPTIONS = {
  bd: ['Slim', 'Regular', 'Broad'],
  h: ['Short', 'Small', 'Average', 'Tall', 'Very tall'],
  hr: ['Bald', 'Short', 'Spiky', 'Long', 'Bun', 'Mohawk', 'Curly', 'Ponytail'],
  ey: ['Dots', 'Happy', 'Shades', 'Visor', 'Sleepy', 'Wide'],
  tp: ['T-shirt', 'Hoodie', 'Suit', 'Tank top'],
  bt: ['Trousers', 'Shorts', 'Skirt'],
  hat: ['None', 'Cap', 'Beanie', 'Crown', 'Headphones', 'Top hat'],
  ac: ['None', 'Glasses', 'Gold chain', 'Backpack', 'Cape'],
};

const KEYS = { sk: 'skin', hc: 'hair', tc: 'cloth', bc: 'cloth', sc: 'cloth' };

/** Every look is complete and in range, whatever came in. */
export function cleanLook(input) {
  if (isV2(input)) return cleanLook2(input);
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  const pick = (k, n, d) => {
    const v = Number(src[k]);
    out[k] = Number.isInteger(v) && v >= 0 && v < n ? v : d;
  };
  for (const [k, list] of Object.entries(KEYS)) pick(k, PALETTE[list].length, 0);
  for (const [k, list] of Object.entries(OPTIONS)) pick(k, list.length, k === 'h' ? 2 : k === 'bd' ? 1 : 0);
  if (!input || typeof input !== 'object') return DEFAULT_LOOK();
  return out;
}

const DEFAULT_LOOK = () => ({ sk: 2, hc: 1, tc: 4, bc: 2, sc: 1, bd: 1, h: 2, hr: 1, ey: 0, tp: 1, bt: 0, hat: 0, ac: 0 });

export function randomLook() {
  const r = n => Math.floor(Math.random() * n);
  const look = {};
  for (const [k, list] of Object.entries(KEYS)) look[k] = r(PALETTE[list].length - (k === 'sk' ? 1 : 0));
  for (const [k, list] of Object.entries(OPTIONS)) look[k] = r(list.length);
  // Most people wear no hat and no extra; keep the dice honest about that.
  if (Math.random() < 0.5) look.hat = 0;
  if (Math.random() < 0.5) look.ac = 0;
  if (look.tc === look.bc) look.bc = (look.bc + 2) % PALETTE.cloth.length;
  return look;
}

const STORE = 'chartopia.look';
export function savedLook() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return cleanLook(JSON.parse(raw));
  } catch (e) {}
  return null;
}
export function saveLook(look) {
  try { localStorage.setItem(STORE, JSON.stringify(cleanLook(look))); } catch (e) {}
}

/* ------------------------------------------------------------ materials */
const mats = new Map();
function mat(color, opts) {
  const key = color + (opts ? JSON.stringify(opts) : '');
  let m = mats.get(key);
  if (!m) {
    /* A little of its own colour as glow: the floor is lit for screens, and
       without it a pale shirt reads grey and a dark one disappears. */
    m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color), roughness: 0.62, metalness: 0.04, emissive: new THREE.Color(color), emissiveIntensity: 0.16 }, opts || {}));
    m.userData.shared = true;
    mats.set(key, m);
  }
  return m;
}
const darker = (hex, k = 0.72) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

/* ------------------------------------------------------------ geometry */
/* Parts are collected per moving piece and merged by material, so a whole
   avatar is about fifteen draw calls however many bits it is made of. */
class Piece {
  constructor() { this.parts = []; }
  add(geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    );
    const g = geo.index ? geo : indexed(geo);
    g.applyMatrix4(m);
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    this.parts.push({ g, material });
    return this;
  }
  build() {
    const group = new THREE.Group();
    const byMat = new Map();
    for (const p of this.parts) {
      if (!byMat.has(p.material)) byMat.set(p.material, []);
      byMat.get(p.material).push(p.g);
    }
    for (const [material, geos] of byMat) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      for (const g of geos) if (g !== merged) g.dispose();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    return group;
  }
}
function indexed(g) {
  const n = g.attributes.position.count;
  const idx = new Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  g.setIndex(idx);
  return g;
}

const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cap: (r, len) => new THREE.CapsuleGeometry(r, len, 3, 10),
  sph: (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs),
  half: (r, cut = 0.5) => new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI * cut),
  cyl: (rt, rb, h, s = 14, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open),
  cone: (r, h, s = 8) => new THREE.ConeGeometry(r, h, s),
  torus: (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 6, 16, arc),
};

/* ------------------------------------------------------------ the body */
export function buildAvatar(lookIn) {
  // V2 styles (Toy, Anime) come from a shared parts kit; Basic is built here
  if (isV2(lookIn)) return buildAvatar2(lookIn);
  const look = cleanLook(lookIn);
  const skin = PALETTE.skin[look.sk];
  const hair = PALETTE.hair[look.hc];
  const top = PALETTE.cloth[look.tc];
  const bottom = PALETTE.cloth[look.bc];
  const shoe = PALETTE.cloth[look.sc];
  const mSkin = mat(skin), mHair = mat(hair, { roughness: 0.8 }), mTop = mat(top), mBottom = mat(bottom), mShoe = mat(shoe, { roughness: 0.45 });
  const mInk = mat('#15181d', { roughness: 0.4 });
  const mWhite = mat('#f7f8fa', { roughness: 0.3 });
  const mGold = mat('#f2c14e', { roughness: 0.25, metalness: 0.85 });

  const W = [0.34, 0.4, 0.48][look.bd];      // shoulder width
  const legR = [0.062, 0.07, 0.082][look.bd];
  const armR = [0.055, 0.062, 0.074][look.bd];
  const hipY = 0.74, torsoH = 0.54, shoulderY = hipY + torsoH - 0.06, headY = hipY + torsoH + 0.25, headR = 0.215;

  const root = new THREE.Group();   // moves and turns (the caller owns it)
  const inner = new THREE.Group();  // bobs
  root.add(inner);
  const body = new THREE.Group();
  inner.add(body);

  /* torso */
  const torso = new Piece();
  const sleeveless = look.tp === 3;
  torso.add(G.cap(W / 2.15, torsoH - W / 1.1), mTop, 0, hipY + torsoH / 2, 0, 0, 0, 0, 1, 1, 0.62);
  torso.add(G.cyl(W / 2.3, W / 2.1, 0.16), mBottom, 0, hipY + 0.06, 0, 0, 0, 0, 1, 1, 0.66); // waist
  torso.add(G.cyl(0.06, 0.07, 0.12), mSkin, 0, hipY + torsoH + 0.02, 0);                      // neck
  if (look.tp === 1) {                       // hoodie: hood rolled behind the neck + pocket
    torso.add(G.torus(0.12, 0.05), mTop, 0, hipY + torsoH - 0.01, -0.06, Math.PI / 2.4, 0, 0);
    torso.add(G.box(W * 0.62, 0.12, 0.02), mat(darker(top)), 0, hipY + 0.2, W * 0.31);
  } else if (look.tp === 2) {                // suit: shirt V and tie
    torso.add(G.box(W * 0.22, torsoH * 0.6, 0.02), mWhite, 0, hipY + torsoH * 0.62, W * 0.305);
    torso.add(G.box(0.045, torsoH * 0.46, 0.022), mat('#c2362f'), 0, hipY + torsoH * 0.6, W * 0.31);
  } else if (look.tp === 0) {                // tee: a little chest stripe
    torso.add(G.box(W * 0.9, 0.04, 0.02), mat(darker(top, 0.85)), 0, hipY + torsoH * 0.62, W * 0.305);
  }
  if (look.bt === 2) torso.add(G.cyl(W / 2.1, W / 1.35, 0.3, 14), mBottom, 0, hipY - 0.08, 0, 0, 0, 0, 1, 1, 0.8);
  if (look.ac === 2) {                       // gold chain
    torso.add(G.torus(0.11, 0.012), mGold, 0, hipY + torsoH - 0.07, 0.07, Math.PI / 2.6, 0, 0);
    torso.add(G.sph(0.03, 8, 6), mGold, 0, hipY + torsoH - 0.2, W * 0.31);
  }
  if (look.ac === 3) {                       // backpack
    torso.add(G.box(W * 0.72, torsoH * 0.62, 0.16), mat('#3a4556'), 0, hipY + torsoH * 0.52, -W * 0.36);
    torso.add(G.box(W * 0.5, 0.12, 0.05), mat('#2b3442'), 0, hipY + torsoH * 0.36, -W * 0.46);
  }
  body.add(torso.build());

  /* cape: its own piece so it can sway */
  let cape = null;
  if (look.ac === 4) {
    const c = new Piece();
    c.add(G.box(W * 1.05, 0.82, 0.02), mat(PALETTE.cloth[(look.tc + 9) % PALETTE.cloth.length], { side: THREE.DoubleSide }), 0, -0.41, 0);
    cape = c.build();
    cape.position.set(0, shoulderY + 0.04, -W * 0.33);
    body.add(cape);
  }

  /* head */
  const head = new Piece();
  head.add(G.sph(headR, 18, 14), mSkin, 0, 0, 0, 0, 0, 0, 1, 1.06, 1);
  head.add(G.sph(0.035, 8, 6), mSkin, headR * 0.98, -0.01, 0, 0, 0, 0, 0.6, 1, 1);   // ears
  head.add(G.sph(0.035, 8, 6), mSkin, -headR * 0.98, -0.01, 0, 0, 0, 0, 0.6, 1, 1);
  const fz = headR * 0.93;
  if (look.ey === 0 || look.ey === 5) {
    const r = look.ey === 5 ? 0.034 : 0.024;
    head.add(G.sph(r, 10, 8), mInk, 0.072, 0.02, fz, 0, 0, 0, 1, 1.25, 0.5);
    head.add(G.sph(r, 10, 8), mInk, -0.072, 0.02, fz, 0, 0, 0, 1, 1.25, 0.5);
    if (look.ey === 5) {
      head.add(G.sph(0.01, 6, 4), mWhite, 0.08, 0.035, fz + 0.016);
      head.add(G.sph(0.01, 6, 4), mWhite, -0.064, 0.035, fz + 0.016);
    }
  } else if (look.ey === 1) {
    head.add(G.torus(0.026, 0.008, Math.PI), mInk, 0.072, 0.01, fz);
    head.add(G.torus(0.026, 0.008, Math.PI), mInk, -0.072, 0.01, fz);
  } else if (look.ey === 2) {
    head.add(G.box(0.085, 0.05, 0.02), mInk, 0.07, 0.025, fz + 0.01);
    head.add(G.box(0.085, 0.05, 0.02), mInk, -0.07, 0.025, fz + 0.01);
    head.add(G.box(0.24, 0.014, 0.02), mInk, 0, 0.042, fz + 0.01);
  } else if (look.ey === 3) {
    head.add(G.cyl(headR * 1.02, headR * 1.02, 0.06, 20, true), mat('#38e0ff', { emissive: new THREE.Color('#1a8fb0'), emissiveIntensity: 0.9, side: THREE.DoubleSide }), 0, 0.025, 0.012, 0, 0, 0, 1, 1, 1);
  } else if (look.ey === 4) {
    head.add(G.box(0.06, 0.012, 0.02), mInk, 0.072, 0.01, fz);
    head.add(G.box(0.06, 0.012, 0.02), mInk, -0.072, 0.01, fz);
  }
  // mouth: a small smile
  head.add(G.torus(0.04, 0.008, Math.PI * 0.8), mat('#7a3b2e'), 0, -0.065, fz - 0.005, 0, 0, Math.PI + Math.PI * 0.1);
  if (look.ac === 1 && look.ey !== 2 && look.ey !== 3) {
    head.add(G.torus(0.038, 0.007), mInk, 0.072, 0.02, fz + 0.012);
    head.add(G.torus(0.038, 0.007), mInk, -0.072, 0.02, fz + 0.012);
    head.add(G.box(0.07, 0.008, 0.008), mInk, 0, 0.03, fz + 0.012);
  }

  /* hair */
  const hairCap = (cut = 0.42, s = 1.07) => head.add(G.half(headR * s, cut), mHair, 0, 0.005, -0.01, -0.18, 0, 0, 1, 1.08, 1);
  switch (look.hr) {
    case 1: hairCap(0.4); break;
    case 2:
      hairCap(0.36);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        head.add(G.cone(0.05, 0.13, 6), mHair, Math.cos(a) * 0.1, headR * 0.98, Math.sin(a) * 0.1 - 0.02, Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
      }
      head.add(G.cone(0.055, 0.16, 6), mHair, 0, headR * 1.12, -0.01);
      break;
    case 3:
      hairCap(0.46, 1.09);
      head.add(G.box(headR * 2.05, 0.42, 0.12), mHair, 0, -0.14, -headR * 0.68);
      head.add(G.box(0.07, 0.3, 0.14), mHair, headR * 0.95, -0.1, -0.03);
      head.add(G.box(0.07, 0.3, 0.14), mHair, -headR * 0.95, -0.1, -0.03);
      break;
    case 4:
      hairCap(0.42);
      head.add(G.sph(0.09, 12, 8), mHair, 0, headR * 1.08, -0.08);
      break;
    case 5:
      for (let i = 0; i < 6; i++) head.add(G.box(0.05, 0.13 - Math.abs(i - 2.5) * 0.015, 0.07), mHair, 0, headR * 0.95 + 0.03, 0.12 - i * 0.055, -0.3 + i * 0.12, 0, 0);
      break;
    case 6:
      head.add(G.sph(headR * 1.22, 16, 12), mHair, 0, 0.09, -0.07, 0, 0, 0, 1.04, 0.92, 1);
      break;
    case 7:
      hairCap(0.42);
      head.add(G.cap(0.05, 0.22), mHair, 0, -0.03, -headR * 1.08, 0.35, 0, 0);
      head.add(G.sph(0.06, 10, 8), mHair, 0, 0.1, -headR * 0.95);
      break;
    default: break;
  }

  /* hat */
  const hy = headR * 0.72;
  switch (look.hat) {
    case 1: { // cap, peak to the front
      const mc = mat(PALETTE.cloth[(look.tc + 3) % PALETTE.cloth.length]);
      head.add(G.half(headR * 1.1, 0.45), mc, 0, 0.03, 0, -0.08, 0, 0);
      head.add(G.box(0.24, 0.02, 0.16), mc, 0, 0.06, headR * 1.05, 0.12, 0, 0);
      head.add(G.sph(0.022, 6, 4), mc, 0, headR * 1.12, 0);
      break;
    }
    case 2: { // beanie
      const mb = mat(PALETTE.cloth[(look.tc + 5) % PALETTE.cloth.length], { roughness: 0.95 });
      head.add(G.half(headR * 1.12, 0.5), mb, 0, 0.04, -0.005, -0.1, 0, 0, 1, 1.15, 1);
      head.add(G.cyl(headR * 1.13, headR * 1.13, 0.06, 18), mb, 0, 0.05, -0.005, -0.1, 0, 0);
      head.add(G.sph(0.05, 8, 6), mb, 0, headR * 1.3, -0.03);
      break;
    }
    case 3: // crown
      head.add(G.cyl(0.13, 0.12, 0.08, 12, true), mat('#f2c14e', { roughness: 0.25, metalness: 0.85, side: THREE.DoubleSide }), 0, hy + 0.12, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        head.add(G.cone(0.03, 0.08, 4), mGold, Math.cos(a) * 0.125, hy + 0.2, Math.sin(a) * 0.125);
        head.add(G.sph(0.016, 6, 4), mat('#ff4d6a', { roughness: 0.2 }), Math.cos(a) * 0.13, hy + 0.12, Math.sin(a) * 0.13);
      }
      break;
    case 4: { // headphones
      const mp = mat('#1d2129', { roughness: 0.35 });
      head.add(G.torus(headR * 1.08, 0.018, Math.PI), mp, 0, 0.02, 0, 0, 0, 0);
      head.add(G.cyl(0.07, 0.07, 0.06, 14), mp, headR * 1.05, 0, 0, 0, 0, Math.PI / 2);
      head.add(G.cyl(0.07, 0.07, 0.06, 14), mp, -headR * 1.05, 0, 0, 0, 0, Math.PI / 2);
      head.add(G.cyl(0.05, 0.05, 0.065, 14), mat('#38e0ff', { emissive: new THREE.Color('#1a8fb0'), emissiveIntensity: 0.8 }), headR * 1.07, 0, 0, 0, 0, Math.PI / 2);
      head.add(G.cyl(0.05, 0.05, 0.065, 14), mat('#38e0ff', { emissive: new THREE.Color('#1a8fb0'), emissiveIntensity: 0.8 }), -headR * 1.07, 0, 0, 0, 0, Math.PI / 2);
      break;
    }
    case 5: { // top hat
      const mt = mat('#15181d', { roughness: 0.5 });
      head.add(G.cyl(0.25, 0.25, 0.02, 20), mt, 0, hy + 0.04, 0);
      head.add(G.cyl(0.14, 0.15, 0.26, 18), mt, 0, hy + 0.18, 0);
      head.add(G.cyl(0.152, 0.152, 0.05, 18), mat('#c2362f'), 0, hy + 0.08, 0);
      break;
    }
    default: break;
  }
  const headGroup = head.build();
  const headPivot = new THREE.Group();
  headPivot.position.set(0, headY, 0);
  headPivot.add(headGroup);
  body.add(headPivot);

  /* arms: pivot at the shoulder, hanging down -Y */
  const armLen = 0.48;
  const makeArm = side => {
    const p = new Piece();
    p.add(G.cap(armR, armLen - armR * 2), sleeveless ? mSkin : (look.tp === 0 ? mSkin : mTop), 0, -armLen / 2, 0);
    if (look.tp === 0) p.add(G.cap(armR * 1.22, 0.1), mTop, 0, -0.07, 0);                      // tee sleeve
    if (look.tp === 2) p.add(G.cyl(armR * 1.08, armR * 1.08, 0.04, 10), mWhite, 0, -armLen + 0.06, 0); // cuff
    p.add(G.sph(armR * 1.22, 10, 8), mSkin, 0, -armLen - 0.01, 0.005);                          // hand
    if (!sleeveless && look.tp !== 0) p.add(G.sph(armR * 1.18, 10, 8), mTop, 0, 0, 0);          // shoulder
    const g = p.build();
    const pivot = new THREE.Group();
    pivot.position.set(side * (W / 2 + armR * 0.55), shoulderY, 0);
    pivot.rotation.z = side * 0.08;
    pivot.add(g);
    body.add(pivot);
    return pivot;
  };
  const armL = makeArm(1), armR_ = makeArm(-1);

  /* legs: pivot at the hip */
  const legLen = hipY - 0.06;
  const makeLeg = side => {
    const p = new Piece();
    const bare = look.bt !== 0;
    p.add(G.cap(legR, legLen - legR * 2 - 0.02), bare ? mSkin : mBottom, 0, -legLen / 2 + 0.02, 0);
    if (look.bt === 1) p.add(G.cap(legR * 1.22, 0.16), mBottom, 0, -0.1, 0);                    // shorts
    p.add(G.box(legR * 2.3, 0.09, 0.27), mShoe, 0, -legLen + 0.005, 0.04);                       // shoe
    p.add(G.box(legR * 2.34, 0.025, 0.28), mat('#f4f5f7'), 0, -legLen - 0.035, 0.04);           // sole
    const g = p.build();
    const pivot = new THREE.Group();
    pivot.position.set(side * (W * 0.24), hipY, 0);
    pivot.add(g);
    body.add(pivot);
    return pivot;
  };
  const legL = makeLeg(1), legR_ = makeLeg(-1);

  /* a soft contact shadow, so the figure sits on the floor from any angle */
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), BLOB());
  blob.position.y = 0.02;
  blob.renderOrder = 1;
  root.add(blob);

  const scale = [0.9, 0.95, 1, 1.05, 1.1][look.h];
  body.scale.setScalar(scale);

  const st = { phase: 0, amt: 0, t: Math.random() * 10, emote: '', emoteT: 0 };
  const api = {
    root, inner, blob, look, height: (headY + headR + 0.05) * scale,
    /* speed in m/s; drives the stride so the feet keep up with the floor */
    update(dt, speed) {
      st.t += dt;
      const target = Math.min(1, Math.max(0, (speed || 0) / 1.9));
      st.amt += (target - st.amt) * Math.min(1, dt * 8);
      if (st.amt > 0.02) st.phase += dt * (5.2 + 3.2 * st.amt);
      const s = Math.sin(st.phase), a = st.amt;
      legL.rotation.x = s * 0.62 * a;
      legR_.rotation.x = -s * 0.62 * a;
      armL.rotation.x = -s * 0.55 * a;
      armR_.rotation.x = s * 0.55 * a;
      armL.rotation.z = 0.08 + (1 - a) * Math.sin(st.t * 1.7) * 0.025;
      armR_.rotation.z = -0.08 - (1 - a) * Math.sin(st.t * 1.7 + 1) * 0.025;
      inner.position.y = Math.abs(Math.cos(st.phase)) * 0.045 * a + (1 - a) * Math.sin(st.t * 2.1) * 0.006;
      body.rotation.x = 0.06 * a;
      body.rotation.y = 0;
      headPivot.rotation.y = Math.sin(st.t * 0.6) * 0.12 * (1 - a);
      headPivot.rotation.x = 0;
      if (cape) cape.rotation.x = 0.12 + a * 0.45 + Math.sin(st.t * 3) * 0.04;
      if (st.emoteT > 0) {
        st.emoteT -= dt;
        const k = Math.min(1, st.emoteT * 3, (2.2 - st.emoteT) * 4);
        const w = st.t * 11;
        if (st.emote === 'wave') {
          armR_.rotation.z = -0.08 - 2.55 * k + Math.sin(w) * 0.32 * k;
          armR_.rotation.x = 0;
          headPivot.rotation.z = 0.12 * k;
        } else if (st.emote === 'clap') {
          const c = Math.abs(Math.sin(w * 0.9)) * 0.35;
          armL.rotation.x = armR_.rotation.x = -1.25 * k;
          armL.rotation.z = (-0.35 - c) * k + 0.08 * (1 - k);
          armR_.rotation.z = (0.35 + c) * k - 0.08 * (1 - k);
        } else if (st.emote === 'dance') {
          body.rotation.y = Math.sin(w * 0.5) * 0.5 * k;
          inner.position.y += Math.abs(Math.sin(w * 0.5)) * 0.09 * k;
          armL.rotation.z = (2.3 + Math.sin(w) * 0.4) * k + 0.08 * (1 - k);
          armR_.rotation.z = (-2.3 + Math.sin(w + 1) * 0.4) * k - 0.08 * (1 - k);
          legL.rotation.x = Math.sin(w * 0.5) * 0.3 * k;
          legR_.rotation.x = -Math.sin(w * 0.5) * 0.3 * k;
        } else {
          // heart, laugh, fire: a happy little hop
          inner.position.y += Math.abs(Math.sin(st.emoteT * 9)) * 0.06 * k;
          headPivot.rotation.x = -0.15 * k;
        }
      }
    },
    play(e) { st.emote = e; st.emoteT = 2.2; },
    dispose() {
      root.traverse(o => {
        if (o.isMesh) {
          o.geometry.dispose();
          if (!o.material.userData.shared) { o.material.map?.dispose(); o.material.dispose(); }
        }
        if (o.isSprite) { o.material.map?.dispose(); o.material.dispose(); }
      });
      root.removeFromParent();
    },
  };
  api.update(0, 0);
  return api;
}

let blobMat = null;
function BLOB() {
  if (blobMat) return blobMat;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 3, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.45)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false });
  blobMat.userData.shared = true;
  return blobMat;
}

/* ------------------------------------------------------------ labels */
/** A name tag that always faces the camera and stays readable over anything. */
export function nameTag(text, opts = {}) {
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d');
  const font = '600 34px "Chakra Petch", system-ui, sans-serif';
  c.font = font;
  const label = String(text || '').slice(0, 26);
  const w = Math.ceil(c.measureText(label).width) + 44 + (opts.dot ? 22 : 0);
  cv.width = Math.max(96, w);
  cv.height = 60;
  c.font = font;
  c.fillStyle = 'rgba(12,18,24,0.82)';
  const r = 18;
  c.beginPath();
  c.roundRect ? c.roundRect(2, 4, cv.width - 4, 52, r) : c.rect(2, 4, cv.width - 4, 52);
  c.fill();
  c.strokeStyle = opts.me ? 'rgba(47,232,140,0.85)' : 'rgba(255,255,255,0.22)';
  c.lineWidth = 2;
  c.stroke();
  let x = 22;
  if (opts.dot) {
    c.fillStyle = '#2fe88c';
    c.beginPath();
    c.arc(x + 6, 30, 7, 0, Math.PI * 2);
    c.fill();
    x += 22;
  }
  c.fillStyle = '#eef6fb';
  c.textBaseline = 'middle';
  c.fillText(label, x, 31);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  const h = 0.2;
  sp.scale.set(h * (cv.width / cv.height), h, 1);
  sp.renderOrder = 999;
  return sp;
}

const EMOJI = { wave: '👋', clap: '👏', heart: '❤️', laugh: '😂', fire: '🔥', dance: '🕺' };
export const EMOTES = Object.keys(EMOJI);
export function emoteGlyph(e) { return EMOJI[e] || ''; }

/** A floating emoji that rises and fades; call tick(dt) until it returns false. */
export function emoteBubble(e) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const c = cv.getContext('2d');
  c.font = '72px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(EMOJI[e] || '✨', 48, 54);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  sp.renderOrder = 1000;
  sp.scale.set(0.42, 0.42, 1);
  let t = 0;
  return {
    sprite: sp,
    tick(dt) {
      t += dt;
      sp.position.y += dt * 0.35;
      const s = 0.42 * Math.min(1, t * 6);
      sp.scale.set(s, s, 1);
      sp.material.opacity = t < 1.6 ? 1 : Math.max(0, 1 - (t - 1.6) / 0.6);
      if (t > 2.2) {
        sp.removeFromParent();
        tex.dispose();
        sp.material.dispose();
        return false;
      }
      return true;
    },
  };
}
