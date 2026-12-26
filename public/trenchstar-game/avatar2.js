/* The shared anime kit and its animation clips.
   The moves are KayKit's character animations (CC0, Kay Lousberg). The kits are
   built by tools/avatar-kit (headless Blender), see avatars/README.md.

   Facing: +Z, like every other character on the floor. */
import * as THREE from 'three';
import { paintAnimeFace } from './anime-face.js?v=20261213-atelier';
import { tailorAnime } from './tailor.js?v=20261213-atelier';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
export const PALETTE2 = {
  skin: ['#ffe8d6', '#ffe0c7', '#f6cfa8', '#f0c4a0', '#e9b88f', '#d79e72', '#c98a5e', '#a86d45', '#8d5a3b', '#6b4430', '#4e3020', '#c9e7d9'],
  hair: ['#1c1714', '#2b1b14', '#3b2a1f', '#6b4527', '#a5652f', '#d8a656', '#f2dc9b', '#e9e5df', '#8f949c', '#c2362f', '#ff7ab8', '#e879f9', '#6b4ad6', '#5b8cff', '#38e0ff', '#36d39a', '#f4c7bb', '#b7abff', '#6b203d', '#083d56', '#00bca4', '#e6ff66', '#f94638', '#332657', '#aa7463', '#d4edff'],
  cloth: ['#f4f5f7', '#1d2129', '#3a4556', '#6d7787', '#2b62d9', '#5b8cff', '#38e0ff', '#2fe88c', '#1f7a4c', '#ffc24b', '#ff8a3d', '#ff4d6a', '#b03050', '#ff7ab8', '#e879f9', '#7a5cff', '#8b6a4a', '#d9c7a3', '#f4c7bb', '#b7abff', '#6b203d', '#083d56', '#00bca4', '#e6ff66', '#f94638', '#332657', '#aa7463', '#d4edff'],
  eye: ['#4a3426', '#6b4527', '#3b5f8a', '#2f6f8a', '#4a7a3a', '#2f8a7a', '#7a4bd6', '#d6453b', '#c28a2b', '#1c1714', '#f4c7bb', '#b7abff', '#6b203d', '#083d56', '#00bca4', '#e6ff66', '#f94638', '#332657', '#aa7463', '#d4edff'],
};

/* Options per style. The order is the number that travels, so only ever add to the end. */
export const OPTIONS2 = {
  anime: {
    hr: [['long', 'Long'], ['bob', 'Bob'], ['spiky', 'Spiky'], ['crop', 'Crop'], ['ponytail', 'Ponytail'], ['puffs', 'Puffs'], ['buzz', 'Buzz'], ['none', 'Bald'], ['twins', 'Twin tails'], ['wolf', 'Wolf cut'], ['cascade', 'Cascade'], ['luna', 'Moon buns']],
  },
};
export const PARTS2 = {
  tp: [['tee', 'T-shirt'], ['hoodie', 'Hoodie'], ['jacket', 'Jacket'], ['none', 'None'], ['vest', 'Tech vest'], ['coat', 'Long coat'], ['knit', 'Mock neck']],
  bt: [['joggers', 'Joggers'], ['shorts', 'Shorts'], ['skirt', 'Skirt'], ['bare', 'None'], ['flare', 'Flared skirt'], ['wide', 'Wide leg']],
  ft: [['shoes','High tops'], ['shoes_bare','Barefoot'], ['shoes_boots','Boots'], ['shoes_low','Trainers']],
  hat: [['', 'None'], ['cap', 'Cap'], ['beanie', 'Beanie'], ['phones', 'Headphones'], ['ears','Cat ears'], ['halo','Halo']],
  ac: [['', 'None'], ['glasses', 'Glasses'], ['chain', 'Gold chain'], ['drops','Drop earrings'], ['pins','Hair pins']],
  ey: [['round', 'Round'], ['happy', 'Happy'], ['sleepy', 'Sleepy'], ['sharp', 'Sharp'], ['sparkle', 'Sparkle']],
  mo: [['smile', 'Smile'], ['grin', 'Grin'], ['small', 'Small'], ['cat', 'Cat'], ['flat', 'Calm']],
  h: [['', 'Short'], ['', 'Small'], ['', 'Average'], ['', 'Tall'], ['', 'Very tall']],
};

const RANGES = {
  st: 2, sk: PALETTE2.skin.length, hr: OPTIONS2.anime.hr.length, ft: PARTS2.ft.length, hc: PALETTE2.hair.length, ey: PARTS2.ey.length, ec: PALETTE2.eye.length,
  mo: PARTS2.mo.length, bl: 2, tp: PARTS2.tp.length, tc: PALETTE2.cloth.length, tt: PALETTE2.cloth.length,
  bt: PARTS2.bt.length, bc: PALETTE2.cloth.length, sc: PALETTE2.cloth.length, hat: PARTS2.hat.length,
  hac: PALETTE2.cloth.length, ac: PARTS2.ac.length, h: 5,
};
const DEFAULT2 = { v: 2, st: 1, sk: 3, hr: 7, hc: 1, ey: 0, ec: 0, mo: 0, bl: 0, ft: 1, tp: 3, tc: 15, tt: 0, bt: 3, bc: 1, sc: 0, hat: 0, hac: 11, ac: 0, h: 2 };

export function isV2(look) { return !!look && typeof look === 'object' && Number(look.v) === 2; }

/** A V2 look is complete and in range, whatever came in. */
export function cleanLook2(input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = { v: 2 };
  for (const [k, n] of Object.entries(RANGES)) {
    const v = Number(src[k]);
    out[k] = Number.isInteger(v) && v >= 0 && v < n ? v : DEFAULT2[k];
  }
  if (Number(src.st) === 0) out.hr = [1,5,2,3,0,6,4,7][out.hr] ?? out.hr;
  if (isV2(src) && src.ft == null) out.ft = 0;
  out.st = 1;
  return out;
}

export function defaultLook2() { return { ...DEFAULT2 }; }

export function randomLook2() {
  const r = n => Math.floor(Math.random() * n);
  const look = { v: 2, st: 1 };
  for (const [k, n] of Object.entries(RANGES)) if (k !== 'st') look[k] = r(n);
  look.sk = r(PALETTE2.skin.length - 1);
  if (Math.random() < 0.55) look.hat = 0;
  if (Math.random() < 0.6) look.ac = 0;
  if (Math.random() < 0.85 && look.hr === 7) look.hr = r(7);
  if (look.tc === look.bc) look.bc = (look.bc + 3) % PALETTE2.cloth.length;
  if (look.tp === 3) look.tp = 4;
  if (look.bt === 3) look.bt = 5;
  if (look.ft === 1) look.ft = 2;
  look.bl = 1;
  return cleanLook2(look);
}

/* ------------------------------------------------------------ the kit */
const kits = {};
let loader = null;
function loadKit() {
  const style = 'anime';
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
    retargetStride(g.scene, clips);
    tailorAnime(g.scene);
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
    float band = abs(normal.y - 0.36 + 0.028 * sin(normal.x * 8.0));
    outgoingLight += vec3(0.082, 0.068, 0.11) * (1.0 - smoothstep(0.025, 0.12, band)) * facing;
  ` : '';
  const skinLight = slot === 'face' || slot === 'skin' ? `
    outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(1.03, 0.86, 0.84), 0.46);
    outgoingLight += vec3(0.052, 0.011, 0.009) * (1.0 - facing) * diffuseColor.r;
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
    m = new THREE.MeshToonMaterial({ color: c, gradientMap: toonGrad });
    m.onBeforeCompile = shader => finishAnime(shader, slot);
    m.customProgramCacheKey = () => ['hair', 'skin'].includes(slot) ? 'anime-' + slot : 'animeBody';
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
    paintAnimeFace(c, {
      eye: PARTS2.ey[look.ey][0], iris: PALETTE2.eye[look.ec],
      brows: PALETTE2.hair[look.hc], mouth: PARTS2.mo[look.mo][0], blush: look.bl,
    });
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
  m = new THREE.MeshToonMaterial({ color: new THREE.Color(skin), gradientMap: toonGrad, map: f.tex });
  m.onBeforeCompile = s => {
    finishAnime(s, 'face');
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
  const style = 'anime';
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

  api.ready = loadKit().then(kit => {
    if (st.dead) return api;
    const want = new Set(['body', 'head', PARTS2.ft[look.ft][0],
      'top_' + PARTS2.tp[look.tp][0], 'bottom_' + PARTS2.bt[look.bt][0]]);
    const hr = OPTIONS2[style].hr[look.hr][0];
    const hat = PARTS2.hat[look.hat][0];
    if (hr !== 'none') {
      // under a cap or beanie the kit has the same hair cut at the rim
      // a buzz cut (no cut version in the kit) hides under the hat entirely
      if (hat !== 'cap' && hat !== 'beanie') want.add('hair_' + hr);
      else if (kit.parts.has('hair_' + hr + '_hat')) want.add('hair_' + hr + '_hat');
    }
    if (['twins','wolf','cascade','luna'].includes(hr)) {
      want.add(hat === 'cap' || hat === 'beanie' ? 'hair_bob_hat' : 'hair_bob');
      want.add('hair_' + hr);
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
      if (o.isSkinnedMesh) {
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
    fade('idle');
    st.mixer.update(Math.random() * 2);
    return api;
  });
  return api;
}

// Retarget the broad source rig once, before any characters share its clips.
// Use the opposite phase of each thigh for a forward/back swing and retain
// the wrist twist from the neutral pose. Gestures keep their authored keys.
function retargetStride(scene, clips) {
  scene.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(scene);
  const arms = ['l', 'r'].map(side => {
    const upper = scene.getObjectByName('upperarm' + side);
    const lower = scene.getObjectByName('lowerarm' + side);
    return {
      upper, lower, sign: side === 'l' ? 1 : -1,
      hip: scene.getObjectByName('upperleg' + side),
      knee: scene.getObjectByName('lowerleg' + side),
      rest: upper.getWorldQuaternion(new THREE.Quaternion()),
      lowerRest: lower.quaternion.clone(),
    };
  });
  const forward = new THREE.Vector3();
  const shoulder = new THREE.Quaternion();
  const armWorld = new THREE.Quaternion();
  const target = new THREE.Vector3();
  const sideAxis = new THREE.Vector3();
  const bend = new THREE.Quaternion();
  for (const name of ['idle', 'walk', 'run']) {
    const clip = clips[name];
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    const count = Math.ceil(clip.duration * 30);
    const times = Array.from({length: count + 1}, (_, i) => i * clip.duration / count);
    const keys = new Map();
    for (const {upper, lower} of arms) {
      keys.set(upper.name + '.quaternion', []);
      keys.set(lower.name + '.quaternion', []);
    }
    action.play();
    for (const time of times) {
      mixer.setTime(time);
      scene.updateMatrixWorld(true);
      for (const {upper, lower, hip, knee, sign, rest, lowerRest} of arms) {
        forward.setFromMatrixPosition(knee.matrixWorld);
        const stride = (hip.matrixWorld.elements[14] - forward.z) / .39;
        const running = name === 'run';
        const swing = name === 'idle' ? -.1 : THREE.MathUtils.clamp(stride * .71, -.75, .67) - (running ? .33 : .13);
        const angle = running ? 1.02 : .32;
        sideAxis.set(sign, 0, 0);
        target.set(.225 * sign, -Math.cos(swing), Math.sin(swing)).normalize();
        armWorld.setFromUnitVectors(sideAxis, target).multiply(rest);
        upper.parent.getWorldQuaternion(shoulder).invert().multiply(armWorld);
        keys.get(upper.name + '.quaternion').push(...shoulder.toArray());
        // Fold the forearm forward in the character frame, then convert back
        // into the upper arm's local space.
        bend.setFromAxisAngle(sideAxis.set(1, 0, 0), -angle).multiply(armWorld);
        armWorld.invert().multiply(bend).multiply(lowerRest);
        keys.get(lower.name + '.quaternion').push(...armWorld.toArray());
      }
    }
    action.stop();
    mixer.uncacheClip(clip);
    clip.tracks = clip.tracks.filter(track => !keys.has(track.name));
    for (const [track, values] of keys) {
      clip.tracks.push(new THREE.QuaternionKeyframeTrack(track, times, values));
    }
  }
  mixer.uncacheRoot(scene);
  scene.updateMatrixWorld(true);
}
/* glTF meshes with several materials load as a group of meshes; the part is the named node */
function partName(o) {
  let n = o;
  const re = /^(body|head|shoes(?:_[a-z]+)?|(?:top|bottom|hair|hat|acc)_[a-z]+(?:_hat)?)(?:_\d+)?$/;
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
