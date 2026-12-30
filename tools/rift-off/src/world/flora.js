import * as THREE from 'three';
import { bendShader } from './wind.js';
import { growth, HALF, noise } from './cover.js';
import { newTrs, trs } from './util.js';

/**
 * FLORA: everything alive. Every blade and leaf is a real little shape, not a
 * picture on a card, so edges stay crisp up close and nothing needs sorting.
 *
 *   makeBlades, makeLeafBall, makeIvy, makeVine, makeFern, makeFlower   shapes
 *   floraMaterial(name, opts)                                           shading
 *   Garden                                                              grass
 *   growTree(map, x, z, opts)                                           trees
 */

// ------------------------------------------------------------------ shapes --
class Soup {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.s = [];
    this.i = [];
  }
  v(x, y, z, n, c, sx = 0, sz = 0) {
    this.p.push(x, y, z);
    this.n.push(n[0], n[1], n[2]);
    this.c.push(c[0], c[1], c[2]);
    this.s.push(sx, sz);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) {
    this.i.push(a, b, c);
  }
  build(side = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.s, 2));
    if (side) g.setAttribute('aSide', new THREE.Float32BufferAttribute(this.s, 2));
    g.setIndex(this.i);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/** One tuft of grass, a metre high; instances scale it down. */
export function makeBlades(rng, { blades = 9, seg = 3, spread = 0.3, width = 0.011, seeds = 0 } = {}) {
  const S = new Soup();
  const root = [0.016, 0.032, 0.009];
  const mid = [0.066, 0.128, 0.022];
  const tip = [0.15, 0.225, 0.055];
  for (let b = 0; b < blades; b++) {
    const a = rng.float() * 6.283;
    const r = Math.sqrt(rng.float()) * spread;
    const x0 = Math.cos(a) * r;
    const z0 = Math.sin(a) * r;
    // Mostly short, a few long ones that stand out.
    const h = 0.42 + 0.66 * rng.float() ** 1.7;
    const la = rng.float() * 6.283;
    const lean = rng.range(0.14, 0.68) * h;
    // Some tips fold right over, where there are enough joints to do it softly.
    const droop = rng.range(0.08, 0.5) * lean * (seg > 3 ? 1 : 0.4);
    const lx = Math.cos(la);
    const lz = Math.sin(la);
    const fa = la + 1.57 + rng.range(-0.7, 0.7);
    const sx = Math.cos(fa) * width * rng.range(0.75, 1.3);
    const sz = Math.sin(fa) * width * rng.range(0.75, 1.3);
    const v = rng.range(0.78, 1.2);
    let pa = -1;
    let pb = -1;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg;
      // A cubic Bezier: straight up from the root, bent over near the tip.
      const u = 1 - t;
      const out = 3 * u * u * t * 0.1 * lean + 3 * u * t * t * 0.5 * lean + t * t * t * lean;
      const cx = x0 + lx * out;
      const cz = z0 + lz * out;
      const cy = 3 * u * u * t * 0.42 * h + 3 * u * t * t * 0.86 * h + t * t * t * (h - droop);
      const c = mul3(t < 0.45 ? mix3(root, mid, t / 0.45) : mix3(mid, tip, (t - 0.45) / 0.55), v);
      const n = [lx * 0.55 * t, 1, lz * 0.55 * t];
      const w = k === seg ? 0 : 1 - 0.55 * t * t;
      if (k === seg) {
        const q = S.v(cx, cy, cz, n, c);
        S.tri(pa, pb, q);
      } else {
        const q0 = S.v(cx - sx * w, cy, cz - sz * w, [n[0] - (sx / width) * 0.4, 1, n[2] - (sz / width) * 0.4], c, -sx * w, -sz * w);
        const q1 = S.v(cx + sx * w, cy, cz + sz * w, [n[0] + (sx / width) * 0.4, 1, n[2] + (sz / width) * 0.4], c, sx * w, sz * w);
        if (k) {
          S.tri(pa, pb, q1);
          S.tri(pa, q1, q0);
        }
        pa = q0;
        pb = q1;
      }
    }
    if (b < seeds) {
      // a seed head: a little ear of grain on the longest stalks
      const c = [0.42, 0.34, 0.14];
      const cx = x0 + lx * lean;
      const cz = z0 + lz * lean;
      const top = h - droop;
      // Grains in pairs, each pointing up and out, smaller towards the tip.
      for (let k = 0; k < 5; k++) {
        const y = top - 0.05 + k * 0.024;
        const w = 0.62 * (1 - k * 0.13);
        for (const e of [-1, 1]) {
          const q0 = S.v(cx, y, cz, [0, 1, 0], mul3(c, 0.7));
          const q1 = S.v(cx + sx * w * e, y + 0.018, cz + sz * w * e, [0, 1, 0], c);
          const q2 = S.v(cx + sx * w * 0.35 * e, y + 0.046, cz + sz * w * 0.35 * e, [0, 1, 0], mul3(c, 1.15));
          S.tri(q0, q1, q2);
        }
      }
    }
  }
  return S.build(true);
}

/** One kite-shaped leaf, folded a little along its rib. */
function leaf(S, o, dir, side, nrm, len, wid, c, shadeN) {
  const n = shadeN ?? nrm;
  const at = (l, w, d) => [o[0] + dir[0] * l + side[0] * w + nrm[0] * d, o[1] + dir[1] * l + side[1] * w + nrm[1] * d, o[2] + dir[2] * l + side[2] * w + nrm[2] * d];
  const a = S.v(...at(0, 0, 0), n, mul3(c, 0.72), 0, 0.01);
  const l = S.v(...at(len * 0.3, -wid, wid * 0.35), n, mul3(c, 0.96), -1, 0.3);
  const r = S.v(...at(len * 0.3, wid, wid * 0.35), n, mul3(c, 0.88), 1, 0.3);
  const t = S.v(...at(len, 0, -len * 0.12), n, mul3(c, 1.12), 0, 1);
  if (S.round) {
    const l2 = S.v(...at(len * 0.68, -wid * 0.72, wid * 0.2 - len * 0.05), n, mul3(c, 1.06), -0.72, 0.68);
    const r2 = S.v(...at(len * 0.68, wid * 0.72, wid * 0.2 - len * 0.05), n, mul3(c, 0.98), 0.72, 0.68);
    S.tri(a, r, l);
    S.tri(l, r, r2);
    S.tri(l, r2, l2);
    S.tri(l2, r2, t);
    return;
  }
  S.tri(a, r, t);
  S.tri(a, t, l);
}
const nrmz = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const GREENS = [
  [0.075, 0.17, 0.028],
  [0.11, 0.215, 0.034],
  [0.05, 0.125, 0.026],
  [0.16, 0.25, 0.04],
];

/** A clump of leaves about a metre across, for tree crowns and bushes. */
export function makeLeafBall(rng, { leaves = 60, size = 0.15, r = 0.62, greens = GREENS, round = true } = {}) {
  const S = new Soup();
  S.round = round;
  for (let i = 0; i < leaves; i++) {
    const u = rng.range(-1, 1);
    const a = rng.float() * 6.283;
    const q = Math.sqrt(1 - u * u);
    const out = [Math.cos(a) * q, u, Math.sin(a) * q];
    const rr = r * (0.45 + 0.55 * Math.cbrt(rng.float()));
    const o = [out[0] * rr, out[1] * rr * 0.78, out[2] * rr];
    const dir = nrmz([out[0] + rng.range(-0.8, 0.8), out[1] * 0.4 - 0.25 + rng.range(-0.5, 0.5), out[2] + rng.range(-0.8, 0.8)]);
    const up = nrmz([rng.range(-0.6, 0.6), 1, rng.range(-0.6, 0.6)]);
    const side = nrmz(cross(dir, up));
    const nn = cross(side, dir);
    const l = size * rng.range(0.7, 1.35);
    const c = mul3(greens[Math.floor(rng.float() * greens.length)], (0.62 + 0.5 * (rr / r) * (0.6 + 0.4 * out[1])) * rng.range(0.85, 1.15));
    leaf(S, o, dir, side, nn, l, l * 0.34, c, nrmz([out[0] * 0.8 + nn[0] * 0.35, out[1] * 0.6 + 0.55, out[2] * 0.8 + nn[2] * 0.35]));
  }
  return S.build();
}

const IVY = [
  [0.045, 0.115, 0.024],
  [0.07, 0.16, 0.03],
  [0.032, 0.085, 0.02],
  [0.1, 0.19, 0.036],
];
/** Ivy on a wall that faces +z, about 1.7 m square, thinning at its edge. */
export function makeIvy(rng, { leaves = 80, size = 0.15, w = 0.95, round = true } = {}) {
  const S = new Soup();
  S.round = round;
  for (let i = 0; i < leaves; i++) {
    const a = rng.float() * 6.283;
    const r = Math.pow(rng.float(), 0.62) * w;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    const lift = rng.range(0.02, 0.13) * (1.15 - r / w);
    const sw = rng.range(-0.9, 0.9);
    const dir = nrmz([Math.sin(sw), -Math.cos(sw), rng.range(0.05, 0.5)]);
    const nn0 = nrmz([rng.range(-0.35, 0.35), rng.range(0.15, 0.6), 1]);
    const side = nrmz(cross(dir, nn0));
    const nn = cross(side, dir);
    const l = size * rng.range(0.65, 1.3);
    const c = mul3(IVY[Math.floor(rng.float() * IVY.length)], rng.range(0.8, 1.25) * (0.75 + lift * 3));
    leaf(S, [x, y, lift], dir, side, nn, l, l * 0.42, c, nrmz([nn[0] * 0.6, nn[1] * 0.6 + 0.35, 1]));
  }
  return S.build();
}

/** A hanging strand, one metre long; instances stretch it. */
export function makeVine(rng, { leaves = 26, size = 0.12, round = true } = {}) {
  const S = new Soup();
  S.round = round;
  const bark = [0.016, 0.014, 0.008];
  let px = 0;
  let pz = 0;
  let a = -1;
  let b = -1;
  for (let k = 0; k <= 5; k++) {
    const y = -k / 5;
    const q0 = S.v(px - 0.004, y, pz, [0, 0.3, 1], bark);
    const q1 = S.v(px + 0.004, y, pz, [0, 0.3, 1], bark);
    if (k) {
      S.tri(a, b, q1);
      S.tri(a, q1, q0);
    }
    a = q0;
    b = q1;
    px += rng.range(-0.05, 0.05);
    pz += rng.range(-0.05, 0.05);
  }
  for (let i = 0; i < leaves; i++) {
    const y = -Math.pow(rng.float(), 0.8);
    const t = rng.float() * 6.283;
    const o = [Math.cos(t) * 0.05, y, Math.sin(t) * 0.05];
    const dir = nrmz([Math.cos(t), -0.45, Math.sin(t)]);
    const side = nrmz(cross(dir, [0, 1, 0]));
    const l = size * rng.range(0.6, 1.25) * (1 + y * 0.45);
    const c = mul3(IVY[Math.floor(rng.float() * IVY.length)], rng.range(0.9, 1.4));
    leaf(S, o, dir, side, cross(side, dir), l, l * 0.4, c, nrmz([Math.cos(t), 0.7, Math.sin(t)]));
  }
  return S.build();
}

/** A fern, about 0.8 m across. */
export function makeFern(rng, { fronds = 9, pairs = 9 } = {}) {
  const S = new Soup();
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * 6.283 + rng.range(-0.25, 0.25);
    const L = rng.range(0.42, 0.68);
    const H = rng.range(0.28, 0.5);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pt = (t) => [ca * L * t, H * (1.9 * t - 1.65 * t * t) + 0.02, sa * L * t];
    const c = mul3(GREENS[f % 2 ? 1 : 0], rng.range(0.8, 1.15));
    for (let k = 1; k <= pairs; k++) {
      const t = k / pairs;
      const o = pt(t * 0.97);
      const w = 0.15 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)) + 0.012;
      for (const s of [-1, 1]) {
        const dir = nrmz([-sa * s + ca * 0.5, -0.12, ca * s + sa * 0.5]);
        const side = nrmz(cross(dir, [0, 1, 0]));
        leaf(S, o, dir, side, [0, 1, 0], w, 0.024, mul3(c, 0.75 + t * 0.5), [ca * 0.2, 1, sa * 0.2]);
      }
    }
  }
  return S.build();
}

/** Five petals round a yolk, on a stalk. White: instances tint it. */
export function makeFlower(rng) {
  const S = new Soup();
  const stalk = [0.05, 0.12, 0.03];
  const a = S.v(-0.004, 0, 0, [0, 1, 0], stalk);
  const b = S.v(0.004, 0, 0, [0, 1, 0], stalk);
  const c = S.v(0.02, 0.96, 0, [0, 1, 0], stalk);
  S.tri(a, b, c);
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * 6.283 + rng.range(-0.1, 0.1);
    const dir = nrmz([Math.cos(t), 0.32, Math.sin(t)]);
    const side = nrmz(cross(dir, [0, 1, 0]));
    leaf(S, [0.02, 0.96, 0], dir, side, [0, 1, 0], 0.045, 0.015, [0.95, 0.95, 0.95], [0, 1, 0]);
  }
  return S.build();
}

// --------------------------------------------------------------- materials --
/**
 * Leaf shading: the normals are chosen for soft light rather than for the
 * triangle they sit on, and the sun shows through from behind.
 */
export function floraMaterial(name, { grass = 0, leaf: lf = 0, through = 1, rough = 0.62, widen = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  m.name = name;
  m.onBeforeCompile = (sh) => {
    if (widen) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aSide;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          { float far = distance( cameraPosition.xz, instanceMatrix[ 3 ].xz );
            transformed.xz += aSide * clamp( far * 0.11 - 0.75, 0.0, 3.4 ); }`
        );
    }
    bendShader(sh, grass, lf);
    if (!widen) {
      // Leaves up close: a lobed edge cut out of the plain shape, a pale rib with
      // side veins, and patches where the green is not even. uv holds how far
      // across (-1 to 1) and how far along the leaf (0 to 1) a point is.
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = vec3( uv, 0.0 );\n#ifdef USE_INSTANCING\nvLeaf.z = instanceMatrix[ 3 ].x + instanceMatrix[ 3 ].z;\n#endif');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          if ( vLeaf.y > 0.005 ) {
            float across = abs( vLeaf.x ), along = vLeaf.y, px = fwidth( vLeaf.y ) + fwidth( vLeaf.x );
            float close = 1.0 - smoothstep( 0.04, 0.16, px );
            if ( close > 0.0 ) {
              float full = along < 0.3 ? along / 0.3 : ( along < 0.68 ? mix( 1.0, 0.86, ( along - 0.3 ) / 0.38 ) : ( 1.0 - along ) / 0.32 * 0.86 );
              float lobes = 0.74 + 0.26 * cos( ( along - 0.36 ) * 17.0 ) - 0.05 * sin( along * 41.0 + vLeaf.z * 7.0 );
              if ( across > full * lobes + 0.02 && close > 0.25 ) discard;
              float rib = 1.0 - smoothstep( 0.02, 0.05 + px, across );
              float side = abs( fract( along * 5.0 - across * 1.5 ) - 0.5 );
              float vein = ( 1.0 - smoothstep( 0.03, 0.08 + px * 3.0, side ) ) * ( 1.0 - smoothstep( 0.5, 0.95, across ) );
              float even = sin( vLeaf.x * 5.0 + vLeaf.z * 9.0 ) * sin( along * 8.0 + vLeaf.z * 5.0 );
              diffuseColor.rgb *= 1.0 + close * ( 0.16 * even - 0.14 * across );
              diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.7, 1.45, 1.5 ), close * max( rib * 0.8, vein * 0.4 ) );
            }
          }`
        );
    }
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        `float faceDirection = 1.0;
        vec3 normal = normalize( vNormal );
        vec3 nonPerturbedNormal = normal;`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
        {
          float back = pow( clamp( dot( geometryViewDir, - directLight.direction ) * 0.5 + 0.5, 0.0, 1.0 ), 3.0 );
          reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3( ${widen ? '0.92, 1.12, 0.45' : '1.25, 1.1, 0.45'} ) * ( ( 0.06 + ${widen ? '0.34' : '0.5'} * back ) * ${through.toFixed(2)} );
        }
        #endif
        // A low sun turned whole leaves white: keep the shine, lose the glare.
        reflectedLight.directSpecular *= 0.3;`
      );
  };
  m.customProgramCacheKey = () => `flora2${grass},${lf},${through},${widen}`;
  return m;
}

// ------------------------------------------------------------------ garden --
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();

/**
 * Grass, in tiles. Every tile holds its tufts in random order, so drawing only
 * the first part of the list thins it evenly: near tiles draw all of them, far
 * ones a few, each a little wider.
 */
export class Garden {
  constructor(root, rng, groundY, { density = 1, seg = 3 } = {}) {
    this.tiles = [];
    this.low = density < 0.5;
    const plain = density < 1;
    this.mat = floraMaterial('grass', { grass: 0.34, leaf: 0, through: 1, rough: 0.7, widen: true });
    this.geo = plain ? [makeBlades(rng, { blades: seg > 3 ? 9 : 8, seg, seeds: 1 })] : [makeBlades(rng, { blades: 9, seg }), makeBlades(rng, { blades: 8, seg, seeds: 2, spread: 0.24 })];
    const N = plain ? 6 : 8;
    const T = (HALF * 2) / N;
    const g = { d: 0, h: 0, tall: 0 };
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const lists = [[], []];
        const tries = Math.round(T * T * 17 * density);
        for (let k = 0; k < tries; k++) {
          const x = -HALF + (i + rng.float()) * T;
          const z = -HALF + (j + rng.float()) * T;
          Object.assign(g, growth(x, z));
          if (g.d < 0.05 || rng.float() > g.d * (0.35 + 0.65 * Math.min(1, g.h * 1.8))) continue;
          const which = !plain && g.tall > 0.5 && rng.float() < 0.3 ? 1 : 0;
          // Tufts close together share a clump: how high it grows, which way it
          // leans and how dry it is, so the field looks combed and not sown.
          const cx = Math.round(x / 1.3 + 0.7 * noise(z * 0.9, x * 0.9 + 9));
          const cz = Math.round(z / 1.3 + 0.7 * noise(x * 0.9 + 31, z * 0.9));
          const clump = Math.abs(Math.sin(cx * 127.1 + cz * 311.7) * 43758.5453) % 1;
          const dry = noise(x * 0.17 + 70, z * 0.17) * 0.55 + 0.42 * clump + rng.range(-0.22, 0.2);
          const s = g.h * (0.62 + 0.5 * clump) * rng.range(0.8, 1.22);
          const wide = Math.min(1.25, 0.55 + s * 0.75);
          lists[which].push([x, groundY(x, z) - 0.015, z, clump * 40 + rng.range(-1.1, 1.1), wide, s, dry]);
        }
        lists.forEach((list, w) => {
          if (!list.length) return;
          const im = new THREE.InstancedMesh(this.geo[w], this.mat, list.length);
          const col = new Float32Array(list.length * 3);
          list.forEach(([x, y, z, ry, wide, s, dry], k) => {
            trs(_m, x, y, z, ry, wide, s, wide);
            im.setMatrixAt(k, _m);
            const t = Math.min(1, Math.max(0, dry));
            col[k * 3] = 0.7 + 0.85 * t * t;
            col[k * 3 + 1] = 0.98 + 0.04 * t;
            col[k * 3 + 2] = 0.95 + 0.25 * t;
          });
          im.instanceColor = new THREE.InstancedBufferAttribute(col, 3);
          im.name = `grass_${w}`;
          im.receiveShadow = true;
          im.castShadow = false;
          im.matrixAutoUpdate = false;
          im.userData.owNoShadow = true;
          im.userData.owSway = [0.34, 0];
          im.userData.collision = false;
          im.computeBoundingSphere();
          im.boundingSphere.radius += 0.8;
          root.add(im);
          this.tiles.push({ im, n: list.length, x: -HALF + (i + 0.5) * T, z: -HALF + (j + 0.5) * T, r: T * 0.7 });
        });
      }
    }
    this.count = this.tiles.reduce((a, t) => a + t.n, 0);
  }

  update(camera) {
    camera.getWorldPosition(_v);
    for (const t of this.tiles) {
      const d = Math.max(0, Math.hypot(t.x - _v.x, t.z - _v.z, _v.y * 0.6) - t.r);
      const k = Math.min(1, 1 / (0.55 + d * (this.low ? 0.11 : 0.07)));
      t.im.count = Math.max(1, Math.round(t.n * k));
    }
  }

  dispose() {
    for (const t of this.tiles) t.im.dispose();
    for (const g of this.geo) g.dispose();
    this.mat.dispose();
  }
}

// ------------------------------------------------------------------- trees --
/** A bent, tapering limb between points [x, y, z, r]. */
export function limb(points, radial = 7) {
  const S = new Soup();
  const n = points.length;
  let ref = [0.31, 0.12, 0.94];
  let len = 0;
  let prev = -1;
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    const p = points[i];
    if (i) len += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
    const t = nrmz([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const u = nrmz(cross(t, ref));
    const w = cross(u, t);
    ref = w;
    const start = S.p.length / 3;
    for (let k = 0; k <= radial; k++) {
      const q = (k / radial) * 6.2832;
      const nn = [0, 1, 2].map((e) => u[e] * Math.cos(q) + w[e] * Math.sin(q));
      const lump = 1 + 0.12 * Math.sin(q * 3 + i * 1.3) * Math.min(1, p[3] * 5);
      S.v(p[0] + nn[0] * p[3] * lump, p[1] + nn[1] * p[3] * lump, p[2] + nn[2] * p[3] * lump, nn, [0.1, 0.35, 0], (k / radial) * Math.max(1, Math.round(p[3] * 8)), len);
    }
    if (i) for (let k = 0; k < radial; k++) {
      S.tri(prev + k, start + k + 1, prev + k + 1);
      S.tri(prev + k, start + k, start + k + 1);
    }
    prev = start;
  }
  return S.build();
}

/**
 * A tree: a trunk that forks a few times and leaf clumps on every end. `A` is
 * the assembler, the clumps are instances of `leaf0..2`.
 */
export function growTree(A, rng, x, y, z, { h = 7, r = 0.22, spread = 1, lean = 0.12, forks = 3, clump = 1, first = 0.42, tint = 1, dense = 1, thin = 0 } = {}) {
  const ends = [];
  const arm = (o, dir, len, rad, depth) => {
    const pts = [];
    let p = [...o];
    let d = [...dir];
    const n = depth ? 4 : 6;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push([p[0], p[1], p[2], Math.max(0.018, rad * (1 - 0.45 * t) * (!depth && i === 0 ? 1.55 : !depth && i === 1 ? 1.1 : 1))]);
      d = nrmz([d[0] + rng.range(-0.22, 0.22), d[1] + 0.05 * depth, d[2] + rng.range(-0.22, 0.22)]);
      p = [p[0] + (d[0] * len) / n, p[1] + (d[1] * len) / n, p[2] + (d[2] * len) / n];
    }
    A.addOnce('bark', limb(pts, depth ? 5 : 8), newTrs(x, y, z));
    const end = pts[n];
    if (depth >= 2 || depth >= forks) {
      ends.push([end[0], end[1], end[2], depth]);
      return;
    }
    const k = depth ? 3 : 4;
    const off = rng.float() * 6.283;
    for (let i = 0; i < k; i++) {
      const a = off + (i / k) * 6.283 + rng.range(-0.35, 0.35);
      const w = spread * rng.range(0.6, 1.05);
      const nd = nrmz([d[0] * 0.5 + Math.cos(a) * w, d[1] * 0.8 + (depth ? 0.3 : 0.55), d[2] * 0.5 + Math.sin(a) * w]);
      const from = pts[n - (i % 2)];
      arm(from.slice(0, 3), nd, len * rng.range(0.5, 0.72) * (depth ? 1 : 0.85), Math.max(0.03, from[3] * 0.66), depth + 1);
    }
    ends.push([end[0], end[1], end[2], depth]);
  };
  const a = rng.float() * 6.283;
  arm([0, -0.1, 0], nrmz([Math.cos(a) * lean, 1, Math.sin(a) * lean]), h * first, r, 0);
  const s0 = h * 0.2 * clump;
  for (const [ex, ey, ez] of ends) {
    if (rng.float() < thin) continue;
    const n = Math.max(1, Math.round((2.4 + rng.float()) * dense));
    for (let i = 0; i < n; i++) {
      const s = s0 * rng.range(0.8, 1.35);
      const c = tint * rng.range(0.82, 1.2);
      A.put(`leaf${Math.floor(rng.float() * 3)}`, x + ex + rng.range(-0.6, 0.6) * s, y + ey + rng.range(-0.35, 0.5) * s, z + ez + rng.range(-0.6, 0.6) * s, rng.float() * 6.283, s, [c * rng.range(0.9, 1.25), c, c * 0.9]);
    }
  }
  return ends;
}
