/* Chartopia avatars V2: Toy and Anime styles.

   Each style is ONE parts kit (avatars/<style>.glb): a single skeleton, every
   body, hair, outfit, hat and extra skinned to it, and the shared moves (idle,
   walk, run, wave, cheer...). The kit is fetched once and every person on the
   floor reuses it, so sixteen avatars cost one download. A look is still a
   handful of small numbers, so it travels online exactly like a Basic look.

   The face is drawn here, on a small canvas, from the look's numbers (eye shape,
   eye colour, mouth), so faces cost no download at all.

   The moves are KayKit's character animations (CC0, Kay Lousberg). The kits are
   built by tools/avatar-kit (headless Blender), see avatars/README.md.

   Facing: +Z, like every other character on the floor. */
import * as THREE from 'three';
import { tailorAnime } from './tailor.js?v=20261213-detail';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const STYLES = ['toy', 'anime'];
export const STYLE_NAMES = ['Toy', 'Anime'];

export const PALETTE2 = {
  skin: ['#ffe8d6', '#ffe0c7', '#f6cfa8', '#f0c4a0', '#e9b88f', '#d79e72', '#c98a5e', '#a86d45', '#8d5a3b', '#6b4430', '#4e3020', '#c9e7d9'],
  hair: ['#1c1714', '#2b1b14', '#3b2a1f', '#6b4527', '#a5652f', '#d8a656', '#f2dc9b', '#e9e5df', '#8f949c', '#c2362f', '#ff7ab8', '#e879f9', '#6b4ad6', '#5b8cff', '#38e0ff', '#36d39a'],
  cloth: ['#f4f5f7', '#1d2129', '#3a4556', '#6d7787', '#2b62d9', '#5b8cff', '#38e0ff', '#2fe88c', '#1f7a4c', '#ffc24b', '#ff8a3d', '#ff4d6a', '#b03050', '#ff7ab8', '#e879f9', '#7a5cff', '#8b6a4a', '#d9c7a3'],
  eye: ['#4a3426', '#6b4527', '#3b5f8a', '#2f6f8a', '#4a7a3a', '#2f8a7a', '#7a4bd6', '#d6453b', '#c28a2b', '#1c1714'],
};

/* Options per style. The order is the number that travels, so only ever add to the end. */
export const OPTIONS2 = {
  toy: {
    hr: [['bob', 'Bob'], ['puffs', 'Puffs'], ['spiky', 'Spiky'], ['crop', 'Crop'], ['long', 'Long'], ['buzz', 'Buzz'], ['ponytail', 'Ponytail'], ['none', 'Bald']],
  },
  anime: {
    hr: [['long', 'Long'], ['bob', 'Bob'], ['spiky', 'Spiky'], ['crop', 'Crop'], ['ponytail', 'Ponytail'], ['puffs', 'Puffs'], ['buzz', 'Buzz'], ['none', 'Bald']],
  },
};
export const PARTS2 = {
  tp: [['tee', 'T-shirt'], ['hoodie', 'Hoodie'], ['jacket', 'Jacket']],
  bt: [['joggers', 'Joggers'], ['shorts', 'Shorts'], ['skirt', 'Skirt']],
  hat: [['', 'None'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['phones', 'Headphones']],
  ac: [['', 'None'], ['glasses', 'Glasses'], ['chain', 'Gold chain']],
  ey: [['round', 'Round'], ['happy', 'Happy'], ['sleepy', 'Sleepy'], ['sharp', 'Sharp'], ['sparkle', 'Sparkle']],
  mo: [['smile', 'Smile'], ['grin', 'Grin'], ['small', 'Small'], ['cat', 'Cat'], ['flat', 'Calm']],
  h: [['', 'Short'], ['', 'Small'], ['', 'Average'], ['', 'Tall'], ['', 'Very tall']],
};

const RANGES = {
  st: 2, sk: PALETTE2.skin.length, hr: 8, hc: PALETTE2.hair.length, ey: PARTS2.ey.length, ec: PALETTE2.eye.length,
  mo: PARTS2.mo.length, bl: 2, tp: PARTS2.tp.length, tc: PALETTE2.cloth.length, tt: PALETTE2.cloth.length,
  bt: PARTS2.bt.length, bc: PALETTE2.cloth.length, sc: PALETTE2.cloth.length, hat: PARTS2.hat.length,
  hac: PALETTE2.cloth.length, ac: PARTS2.ac.length, h: 5,
};
const DEFAULT2 = { v: 2, st: 0, sk: 3, hr: 0, hc: 1, ey: 0, ec: 0, mo: 0, bl: 1, tp: 1, tc: 15, tt: 0, bt: 0, bc: 1, sc: 0, hat: 0, hac: 11, ac: 0, h: 2 };

export function isV2(look) { return !!look && typeof look === 'object' && Number(look.v) === 2; }

/** A V2 look is complete and in range, whatever came in. */
export function cleanLook2(input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = { v: 2 };
  for (const [k, n] of Object.entries(RANGES)) {
    const v = Number(src[k]);
    out[k] = Number.isInteger(v) && v >= 0 && v < n ? v : DEFAULT2[k];
  }
  return out;
}

export function defaultLook2(style = 0) { return Object.assign(cleanLook2(DEFAULT2), { st: style, hr: 0 }); }

export function randomLook2(style) {
  const r = n => Math.floor(Math.random() * n);
  const look = { v: 2, st: style ?? r(2) };
  for (const [k, n] of Object.entries(RANGES)) if (k !== 'st') look[k] = r(n);
  look.sk = r(PALETTE2.skin.length - 1);
  if (Math.random() < 0.55) look.hat = 0;
  if (Math.random() < 0.6) look.ac = 0;
  if (Math.random() < 0.85 && look.hr === 7) look.hr = r(7);
  if (look.tc === look.bc) look.bc = (look.bc + 3) % PALETTE2.cloth.length;
  look.bl = 1;
  return cleanLook2(look);
}

/* ------------------------------------------------------------ the kit */
const kits = {};
let loader = null;
export function loadKit(style) {
  if (kits[style]) return kits[style];
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  kits[style] = loader.loadAsync(new URL('avatars/' + style + '.glb', import.meta.url).href).then(g => {
    let meta = {};
    g.scene.traverse(o => { if (o.userData && o.userData.kit) { try { meta = JSON.parse(o.userData.kit); } catch (e) {} } });
    const clips = {};
    for (const c of g.animations) {
      /* Moves are rotations; dropping every bone's position track except the
         hips keeps them from pulling the bones back to KayKit's lengths. */
      c.tracks = c.tracks.filter(t => !t.name.endsWith('.position') || /^hips\./.test(t.name));
      c.tracks.forEach(t => { if (t.name.endsWith('.scale')) t.name = ''; });
      c.tracks = c.tracks.filter(t => t.name);
      clips[c.name] = c;
    }
    if (style === 'anime') tailorAnime(g.scene);
    const parts = new Set();
    g.scene.traverse(o => { const n = partName(o); if (n) parts.add(n); });
    return { scene: g.scene, clips, parts, meta: Object.assign({ top: 1.75 }, meta) };
  });
  kits[style].catch(() => { delete kits[style]; });
  return kits[style];
}

/* ------------------------------------------------------------ materials */
const mats = new Map();
const toonGrad = (() => {
  const d = new Uint8Array([110, 110, 110, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
// View-space highlights follow the silhouette on both the floor and the turntable.
function finishAnime(shader, slot) {
  const sheen = slot === 'hair' ? `
    float band = abs(normal.y - 0.32 + 0.035 * sin(normal.x * 8.0));
    outgoingLight += vec3(0.047, 0.044, 0.08) * (1.0 - smoothstep(0.025, 0.12, band)) * facing;
  ` : '';
  const skinLight = slot === 'face' || slot === 'skin' ? `
    outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(1.05, 0.88, 0.87), 0.28);
  ` : '';
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float rim = smoothstep(0.58, 0.95, 1.0 - facing);
    vec3 edge = mix(vec3(0.54, 0.21, 0.32), vec3(0.20, 0.48, 0.66), normal.x * 0.5 + 0.5);
    float keyLight = dot(normal, normalize(vec3(-0.52, 0.68, 0.56)));
    float shade = smoothstep(-0.18, 0.34, keyLight);
    vec3 shadow = vec3(0.45, 0.42, 0.61);
    outgoingLight *= mix(shadow, vec3(1.0), 0.26 + 0.74 * shade);
    outgoingLight *= 0.78 + 0.22 * max(0.0, keyLight);
    outgoingLight += edge * rim * 0.63 + diffuseColor.rgb * 0.095;
    ${sheen}
    ${skinLight}
    #include <opaque_fragment>
  `);
}
function mat(style, slot, color) {
  const key = style + slot + color;
  let m = mats.get(key);
  if (m) return m;
  const c = new THREE.Color(color);
  if (style === 'anime') {
    m = new THREE.MeshToonMaterial({ color: c, gradientMap: toonGrad });
    m.onBeforeCompile = shader => finishAnime(shader, slot);
    m.customProgramCacheKey = () => ['hair', 'skin'].includes(slot) ? 'anime-' + slot : 'animeBody';
  } else if (slot === 'skin') {
    m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, clearcoat: 0.22, clearcoatRoughness: 0.5, sheen: 0.35, sheenColor: new THREE.Color('#ff9a8a'), sheenRoughness: 0.6 });
  } else if (slot === 'hair') {
    m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.35 });
  } else if (slot === 'metal') {
    m = new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: 0.25 });
  } else if (slot === 'shoe' || slot === 'hat') {
    m = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, clearcoat: 0.3 });
  } else {
    m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  }
  /* the floor is lit for screens; a touch of its own colour keeps dark cloth readable */
  if (!m.isMeshToonMaterial) { m.emissive = c.clone(); m.emissiveIntensity = 0.06; }
  m.userData.shared = true;
  mats.set(key, m);
  return m;
}

const outlineMats = new Map();
function outlineMat(width) {
  let m = outlineMats.get(width);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({ color: 0x15121a, side: THREE.BackSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3( position ) + normal * ${width.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => 'ol' + width;
  m.userData.shared = true;
  outlineMats.set(width, m);
  return m;
}

/* ------------------------------------------------------------ face */
const faces = new Map();
function faceTexture(style, look) {
  const key = [style, look.ey, look.ec, look.mo, look.hc, look.bl].join(',');
  let f = faces.get(key);
  if (f) { f.users++; return f; }
  const N = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const c = cv.getContext('2d');
  const P = (u, v) => [N * (0.5 + u / 2), N * (0.5 - v / 2)];
  const toy = style === 'toy';
  const [ey, ex, ew, eh] = toy ? [-0.16, 0.34, 0.15, 0.19] : [-0.10, 0.36, 0.185, 0.17];
  const iris = new THREE.Color(PALETTE2.eye[look.ec]);
  const brow = PALETTE2.hair[look.hc];
  const ink = '#18100e';
  const shape = PARTS2.ey[look.ey][0];
  for (const sx of [-1, 1]) {
    const [cx, cy] = P(sx * ex, ey);
    const w = ew * N / 2, h = eh * N / 2;
    if (!toy) {
      const shadow = c.createRadialGradient(cx, cy - h, 0, cx, cy - h, w * 1.62);
      shadow.addColorStop(0, 'rgba(120, 48, 78, .24)');
      shadow.addColorStop(1, 'rgba(120, 48, 78, 0)');
      c.fillStyle = shadow;
      c.fillRect(cx - w*2, cy - h*3, w*4, h*4);
    }
    if (shape === 'happy') {
      c.strokeStyle = ink; c.lineWidth = N * 0.022; c.lineCap = 'round';
      c.beginPath(); c.ellipse(cx, cy + h * 0.35, w * 0.85, h * 0.6, 0, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
    } else {
      const lid = shape === 'sleepy' ? 0.42 : 0;
      c.save();
      c.beginPath();
      if (toy || lid) {
        c.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
      } else {
        const lift = shape === 'sharp' ? 0.56 : 0.24;
        c.moveTo(cx - sx*w, cy + h*.32);
        c.bezierCurveTo(cx - sx*w*.85, cy - h, cx + sx*w*.42, cy - h*1.08, cx + sx*w*1.09, cy - h*lift);
        c.bezierCurveTo(cx + sx*w*.9, cy + h*.94, cx - sx*w*.38, cy + h*1.11, cx - sx*w, cy + h*.32);
      }
      c.clip();
      c.fillStyle = '#faf8f6'; c.fillRect(cx - w, cy - h, w * 2, h * 2);
      const ir = h * (shape === 'sharp' ? 0.85 : 0.92), irw = ir * (toy ? 0.95 : 0.86), icx = cx - sx * w * 0.06, icy = cy + h * 0.05;
      const g = c.createLinearGradient(icx, icy - ir, icx, icy + ir);
      g.addColorStop(0, '#0c1021');
      g.addColorStop(0.45, '#' + iris.getHexString());
      g.addColorStop(0.82, '#' + iris.clone().lerp(new THREE.Color('#d2f6ff'), 0.35).getHexString());
      g.addColorStop(1, '#' + iris.clone().multiplyScalar(0.42).getHexString());
      c.fillStyle = g; c.beginPath(); c.ellipse(icx, icy, irw, ir, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#0c0808'; c.beginPath(); c.ellipse(icx, icy, ir * 0.38, ir * 0.42, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(icx + irw * 0.32, icy - ir * 0.36, irw * 0.24, ir * 0.22, 0, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 0.85; c.beginPath(); c.ellipse(icx - irw * 0.33, icy + ir * 0.46, irw * 0.12, ir * 0.11, 0, 0, Math.PI * 2); c.fill();
      if (!toy) {
        c.globalAlpha = .55;
        for (let i = 0; i < 5; i++) {
          const angle = Math.PI * (.24 + .13*i);
          const x = icx + Math.cos(angle) * irw * .71;
          const y = icy + Math.sin(angle) * ir * .65;
          c.beginPath();
          c.ellipse(x, y, ir * .038, ir * .085, angle - Math.PI/2, 0, Math.PI*2);
          c.fill();
        }
      }
      if (shape === 'sparkle') {
        c.globalAlpha = 1;
        const st = (x, y, r) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.35 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.fill(); };
        st(icx - irw * 0.1, icy + ir * 0.05, ir * 0.3);
      }
      c.globalAlpha = 1;
      // upper lid shade, and the sleepy lid
      c.fillStyle = 'rgba(40,20,20,0.22)'; c.fillRect(cx - w, cy - h, w * 2, h * 0.35);
      if (lid) { c.fillStyle = '#0000'; c.restore(); c.save(); c.beginPath(); c.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2); c.clip(); c.globalCompositeOperation = 'destination-out'; c.fillRect(cx - w, cy - h, w * 2, h * 2 * lid); c.globalCompositeOperation = 'source-over'; }
      c.restore();
      if (!toy && !lid) {
        c.fillStyle = ink;
        c.beginPath();
        c.moveTo(cx - sx * w, cy + h * 0.32);
        c.bezierCurveTo(cx - sx*w*.75, cy - h*1.14, cx + sx*w*.25, cy - h*1.09, cx + sx*w*1.4, cy - h*.85);
        c.lineTo(cx + sx * w * 0.97, cy - h * 0.31);
        c.quadraticCurveTo(cx, cy - h * 1.17, cx - sx * w, cy + h * 0.32);
        c.fill();
      }
      // lash line
      c.strokeStyle = ink; c.lineCap = 'round'; c.lineWidth = N * 0.018;
      c.beginPath();
      if (lid) { c.moveTo(cx - w * 1.02, cy - h + h * 2 * lid); c.lineTo(cx + w * 1.02, cy - h + h * 2 * lid); }
      else if (toy) c.ellipse(cx, cy, w * 1.03, h * 1.03, 0, Math.PI * 1.06, Math.PI * 1.94);
      c.stroke();
      if (toy && shape === 'sharp') {
        c.lineWidth = N * 0.014;
        c.beginPath(); c.moveTo(cx + sx * w * 0.95, cy - h * 0.3); c.lineTo(cx + sx * w * 1.3, cy - h * 0.62); c.stroke();
      }
    }
    // brow
    c.strokeStyle = brow; c.lineWidth = N * 0.016; c.lineCap = 'round';
    const by = cy - h - N * (toy ? 0.05 : 0.045) - (shape === 'sharp' ? -N * 0.01 : 0);
    c.beginPath();
    c.moveTo(cx - sx * w * 0.85, by + N * (shape === 'sharp' ? 0.018 : 0.008));
    c.quadraticCurveTo(cx, by - N * 0.012, cx + sx * w * 0.95, by + N * (shape === 'sharp' ? -0.004 : 0.006));
    c.stroke();
  }
  if (look.bl) {
    for (const sx of [-1, 1]) {
      const [bx, by] = P(sx * 0.48, ey - eh - 0.12);
      const g = c.createRadialGradient(bx, by, 1, bx, by, N * 0.07);
      g.addColorStop(0, 'rgba(255,110,110,0.49)'); g.addColorStop(1, 'rgba(255,110,110,0)');
      c.fillStyle = g; c.fillRect(bx - N * 0.08, by - N * 0.06, N * 0.16, N * 0.12);
    }
  }
  const [mx, my] = P(0, toy ? -0.55 : -0.52);
  const mouth = PARTS2.mo[look.mo][0];
  const mw = (toy ? 0.11 : 0.105) * N / 2;
  c.lineCap = 'round';
  if (mouth === 'smile' || mouth === 'grin') {
    const k = mouth === 'grin' ? 1.35 : 1;
    c.fillStyle = '#6e282d';
    c.beginPath(); c.moveTo(mx - mw * k, my - N * 0.01); c.quadraticCurveTo(mx, my + N * 0.07 * k, mx + mw * k, my - N * 0.01); c.closePath(); c.fill();
    c.fillStyle = '#eb787d';
    c.beginPath(); c.ellipse(mx, my + N * 0.028 * k, mw * 0.5 * k, N * 0.014 * k, 0, 0, Math.PI * 2); c.fill();
    if (mouth === 'grin') { c.fillStyle = '#fff'; c.fillRect(mx - mw * 0.9, my - N * 0.008, mw * 1.8, N * 0.012); }
  } else if (mouth === 'cat') {
    c.strokeStyle = '#7a3b3b'; c.lineWidth = N * 0.012;
    c.beginPath(); c.arc(mx - mw * 0.45, my, mw * 0.45, 0, Math.PI); c.arc(mx + mw * 0.45, my, mw * 0.45, 0, Math.PI); c.stroke();
  } else if (mouth === 'flat') {
    c.strokeStyle = '#7a3b3b'; c.lineWidth = N * 0.012;
    c.beginPath(); c.moveTo(mx - mw * 0.6, my); c.lineTo(mx + mw * 0.6, my); c.stroke();
  } else {
    c.strokeStyle = '#7a3b3b'; c.lineWidth = N * 0.009;
    c.beginPath();
    c.moveTo(mx - mw, my);
    c.quadraticCurveTo(mx, my + N * 0.018, mx + mw, my - N * 0.006);
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 4;
  f = { tex, users: 1, key };
  faces.set(key, f);
  return f;
}
function releaseFace(f) {
  if (!f || --f.users > 0) return;
  f.tex.dispose();
  faces.delete(f.key);
}
const faceMats = new Map();
function faceMat(style, skin, f) {
  const key = style + skin + f.key;
  let m = faceMats.get(key);
  if (m) { m.userData.users++; return m; }
  m = style === 'anime'
    ? new THREE.MeshToonMaterial({ color: new THREE.Color(skin), gradientMap: toonGrad, map: f.tex })
    : new THREE.MeshPhysicalMaterial({ color: new THREE.Color(skin), map: f.tex, roughness: 0.45, clearcoat: 0.22, clearcoatRoughness: 0.5, sheen: 0.35, sheenColor: new THREE.Color('#ff9a8a'), sheenRoughness: 0.6, emissive: new THREE.Color(skin), emissiveIntensity: 0.06 });
  m.onBeforeCompile = s => {
    if (style === 'anime') finishAnime(s, 'face');
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>',
      'vec4 faceTex = texture2D( map, vMapUv ); diffuseColor.rgb = mix( diffuseColor.rgb, faceTex.rgb, faceTex.a );');
  };
  m.customProgramCacheKey = () => 'face' + style;
  m.userData.users = 1;
  m.userData.key = key;
  faceMats.set(key, m);
  return m;
}
function releaseFaceMat(m) {
  if (!m || --m.userData.users > 0) return;
  faceMats.delete(m.userData.key);
  m.dispose();
}

/* ------------------------------------------------------------ the body */
const HEIGHTS = [0.9, 0.95, 1, 1.05, 1.1];

export function buildAvatar2(lookIn) {
  const look = cleanLook2(lookIn);
  const style = STYLES[look.st];
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const scale = HEIGHTS[look.h];
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), BLOB());
  blob.position.y = 0.02;
  blob.renderOrder = 1;
  root.add(blob);

  const st = { mixer: null, acts: {}, cur: null, emote: null, emoteT: 0, t: 0, amt: 0, dead: false, face: null, faceMat: null, model: null, outlines: [] };
  const api = {
    root, inner, blob, look, v2: true, height: 1.78 * scale, headY: 1.3 * scale,
    ready: null,
    update(dt, speed) {
      st.t += dt;
      if (!st.mixer) return;
      const target = Math.min(1, Math.max(0, (speed || 0) / 1.9));
      st.amt += (target - st.amt) * Math.min(1, dt * 8);
      const want = st.emote ? st.emote : st.amt < 0.06 ? 'idle' : (speed || 0) > 2.6 && st.acts.run ? 'run' : 'walk';
      if (want !== st.cur) fade(want);
      if (st.acts.walk) st.acts.walk.timeScale = Math.max(0.6, Math.min(1.8, (speed || 0) / 1.45));
      if (st.emote) {
        st.emoteT -= dt;
        if (st.emoteT <= 0) { st.emote = null; }
      }
      if (st.danceT > 0) {
        st.danceT -= dt;
        inner.rotation.y = Math.sin(st.t * 6) * 0.35 * Math.min(1, st.danceT * 2);
        inner.position.y = Math.abs(Math.sin(st.t * 6)) * 0.06 * Math.min(1, st.danceT * 2);
      } else { inner.rotation.y *= 0.85; inner.position.y *= 0.85; }
      st.mixer.update(dt);
      armsDown(st);
    },
    play(e) {
      const map = { wave: 'wave', clap: 'interact', heart: 'cheer', laugh: 'cheer', fire: 'cheer', dance: 'cheer' };
      const name = map[e] || 'cheer';
      if (!st.acts[name]) return;
      st.emote = name;
      st.emoteT = Math.max(1.2, st.acts[name].getClip().duration * (e === 'dance' ? 2 : 1) - 0.25);
      if (e === 'dance') st.danceT = st.emoteT;
      fade(name);
    },
    dispose() {
      st.dead = true;
      st.mixer?.stopAllAction();
      st.outlines.forEach(o => o.removeFromParent());
      if (st.face) { releaseFaceMat(st.faceMat); releaseFace(st.face); }
      blob.geometry.dispose();
      root.removeFromParent();
    },
  };
  function fade(name) {
    const next = st.acts[name];
    if (!next) return;
    const prev = st.cur && st.acts[st.cur];
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, 0.25, false);
    st.cur = name;
  }

  api.ready = loadKit(style).then(kit => {
    if (st.dead) return api;
    const want = new Set(['body', 'head', 'shoes',
      'top_' + PARTS2.tp[look.tp][0], 'bottom_' + PARTS2.bt[look.bt][0]]);
    const hr = OPTIONS2[style].hr[look.hr][0];
    const hat = PARTS2.hat[look.hat][0];
    if (hr !== 'none') {
      // under a cap or beanie the kit has the same hair cut at the rim
      // a buzz cut (no cut version in the kit) hides under the hat entirely
      if (hat !== 'cap' && hat !== 'beanie') want.add('hair_' + hr);
      else if (kit.parts.has('hair_' + hr + '_hat')) want.add('hair_' + hr + '_hat');
    }
    if (hat) want.add('hat_' + hat);
    if (PARTS2.ac[look.ac][0]) want.add('acc_' + PARTS2.ac[look.ac][0]);
    const model = SkeletonUtils.clone(kit.scene);
    const drop = [];
    const skin = PALETTE2.skin[look.sk];
    const colors = {
      skin, ink: '#161523', hair: PALETTE2.hair[look.hc], top: PALETTE2.cloth[look.tc], trim: PALETTE2.cloth[look.tt],
      bottom: PALETTE2.cloth[look.bc], shoe: PALETTE2.cloth[look.sc], sole: '#f4f5f7', hat: PALETTE2.cloth[look.hac], metal: '#f2c14e',
    };
    /* a hat flattens the hair under it */
    model.traverse(o => {
      if (!o.isMesh) return;
      const part = partName(o);
      if (!want.has(part)) { drop.push(o); return; }
      o.castShadow = true;
      o.frustumCulled = false;
      const slot = (o.material && o.material.name) || 'top';
      if (slot === 'face') {
        st.face = st.face || faceTexture(style, look);
        st.faceMat = st.faceMat || faceMat(style, skin, st.face);
        o.material = st.faceMat;
      } else {
        o.material = mat(style, slot, colors[slot] || colors.top);
      }
      if (style === 'anime' && o.isSkinnedMesh) {
        const ol = new THREE.SkinnedMesh(o.geometry, outlineMat(o.geometry.attributes.position.normalized ? 0.008 : 0.0013));
        ol.bind(o.skeleton, o.bindMatrix);
        ol.frustumCulled = false;
        o.parent.add(ol);
        st.outlines.push(ol);
      }
    });
    drop.forEach(o => o.removeFromParent());
    const k = (1.75 / (kit.meta.top || 1.75)) * scale;
    model.scale.setScalar(k);
    if (kit.meta.headY) api.headY = kit.meta.headY * k;
    inner.add(model);
    st.model = model;
    st.mixer = new THREE.AnimationMixer(model);
    for (const [name, clip] of Object.entries(kit.clips)) {
      const a = st.mixer.clipAction(clip);
      st.acts[name] = a;
    }
    st.arms = ['upperarml', 'upperarmr'].map(n => model.getObjectByName(n)).filter(Boolean);
    st.armDrop = ARM_DROP[style] || 0;
    fade('idle');
    st.mixer.update(Math.random() * 2);
    armsDown(st);
    return api;
  });
  return api;
}

/* The shared clips were made for wide-shouldered bodies; our arms hang a bit
   closer. Rotate each upper arm toward the body around the model's forward axis. */
const ARM_DROP = { toy: 0.32, anime: 0.265 };
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _mq = new THREE.Quaternion(), _ax = new THREE.Vector3();
function armsDown(st) {
  if (!st.arms || !st.arms.length || !st.armDrop) return;
  st.model.updateMatrixWorld(true);
  st.model.getWorldQuaternion(_mq);
  st.arms.forEach((b, i) => {
    _ax.set(0, 0, 1).applyQuaternion(_mq);
    _q.setFromAxisAngle(_ax, i === 0 ? -st.armDrop : st.armDrop);
    b.parent.getWorldQuaternion(_pq);
    // local' = parent^-1 * R * parent * local
    b.quaternion.premultiply(_pq.clone().invert().multiply(_q).multiply(_pq));
  });
}

/* glTF meshes with several materials load as a group of meshes; the part is the named node */
function partName(o) {
  let n = o;
  const re = /^(body|head|shoes|(?:top|bottom|hair|hat|acc)_[a-z]+(?:_hat)?)(?:_\d+)?$/;
  while (n && n.parent && !re.test(n.name)) n = n.parent;
  const m = n && re.exec(n.name);
  return m ? m[1] : '';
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
