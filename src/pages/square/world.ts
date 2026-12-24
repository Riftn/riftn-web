import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { at, bake, block, lit, matte, put, surface } from '../app/hq/kit';
import { ground, heading } from './ground';
import { glow, glowing } from './light';
import { hologram } from './hologram';
import type { Corner, Hall } from './wire';

/** Things the floor reflects on every device. The crowd is only reflected on a fast one. */
export const SHINES = 1;
export type Quality = { fine: boolean; mirror: number };
type Words = { free: string; host: string; here: (count: number) => string };

const clouds = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * .5 + vn(p * 2.1 + 7.) * .27 + vn(p * 4.3 + 3.) * .15 + vn(p * 9. + 1.) * .08; }`;

/** The same scatter every visit, so the trees stand where they stood. */
const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

export function world(scene: T.Scene, renderer: T.WebGLRenderer, corners: Corner[], quality: Quality, words: Words) {
  const roll = dice(29), { fine } = quality, glowOf = glow(corners);
  scene.fog = new T.FogExp2('#11172f', 0.0072); scene.background = new T.Color('#0a1126');
  const shine = <O extends T.Object3D>(object: O) => { object.traverse(part => part.layers.enable(SHINES)); return object; };

  // ---------------------------------------------------------------- sky and light
  scene.add(shine(new T.Mesh(new T.SphereGeometry(400, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p; ${clouds}
      void main() {
        vec3 d = normalize(p); float y = max(d.y, 0.); vec3 c = mix(vec3(.05, .06, .15), vec3(.008, .014, .05), smoothstep(0., .45, y));
        c += vec3(.5, .2, .22) * exp(-y * 9.) * (.35 + .65 * smoothstep(-.2, 1., -d.z)); vec2 q = d.xz / (d.y + .18);
        float cloud = smoothstep(.45, .8, fbm(q * 1.4 + 3.)); c = mix(c, vec3(.07, .068, .15) + vec3(.12, .05, .07) * exp(-y * 5.), cloud * .6 * smoothstep(.02, .2, y));
        float star = h21(floor(d.xy * 420.) + floor(d.z * 210.)); c += step(.9985, star) * vec3(.7, .8, 1.) * (1. - cloud) * smoothstep(.08, .4, y);
        c *= mix(.42, .8, exp(-y * 6.)); gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }))));
  scene.add(new T.HemisphereLight('#93a8ea', '#40304c', 0.85));
  const moon = new T.DirectionalLight('#a9c2ff', 2.1); moon.position.set(-18, 20, -34); scene.add(moon);
  const warm = new T.DirectionalLight('#ffd6a8', 1.35); warm.position.set(9, 13, 16); scene.add(warm);
  const room = surface(512, 256), g = room.ctx, dusk = g.createLinearGradient(0, 0, 0, 256);
  dusk.addColorStop(0, '#0d1737'); dusk.addColorStop(0.48, '#5a4a6c'); dusk.addColorStop(0.52, '#10131f'); dusk.addColorStop(1, '#0a0b12');
  g.fillStyle = dusk; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 40; i++) { g.fillStyle = ['#bfeeff', '#ffd3a0', '#ffe9cf', '#c9b5ff'][i % 4]; g.globalAlpha = 0.5 + roll() * 0.5; g.fillRect(roll() * 512, 78 + roll() * 44, 2 + roll() * 10, 4 + roll() * 12); }
  room.map.mapping = T.EquirectangularReflectionMapping;
  const sieve = new T.PMREMGenerator(renderer), sheen = sieve.fromEquirectangular(room.map);
  scene.environment = sheen.texture; scene.environmentIntensity = 0.85; sieve.dispose(); room.map.dispose();
  const haloArt = surface(128, 128), soft = haloArt.ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  soft.addColorStop(0, '#fff'); soft.addColorStop(0.2, '#ffffff58'); soft.addColorStop(0.5, '#ffffff14'); soft.addColorStop(1, '#fff0'); haloArt.ctx.fillStyle = soft; haloArt.ctx.fillRect(0, 0, 128, 128);
  const halo = (x: number, y: number, z: number, w: number, h: number, color: string, opacity: number) => {
    const sprite = new T.Sprite(new T.SpriteMaterial({ map: haloArt.map, color, opacity, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    sprite.position.set(x, y, z); sprite.scale.set(w, h, 1); scene.add(shine(sprite)); return sprite;
  };

  // ---------------------------------------------------------------- the ground
  // The paving is drawn once into a tile that repeats, so a phone reads a picture instead of working out noise.
  const tile = new T.WebGLRenderTarget(fine ? 2048 : 1024, fine ? 2048 : 1024, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, depthBuffer: false });
  tile.texture.anisotropy = 8;
  const mason = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 u;
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float wn(vec2 p, float w) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(mod(i, w)), h(mod(i + vec2(1, 0), w)), f.x), mix(h(mod(i + vec2(0, 1), w)), h(mod(i + 1., w)), f.x), f.y); }
      void main() {
        vec2 q = vec2(u.x * 8. + .5 * mod(floor(u.y * 16.), 2.), u.y * 16.), c = mod(floor(q), vec2(8., 16.)), f = fract(q);
        float edge = min(min(f.x, 1. - f.x) * 2.2, min(f.y, 1. - f.y) * 1.1), joint = smoothstep(.006, .026, edge), grain = wn(u * 128., 128.) * .6 + wn(u * 300., 300.) * .4;
        float wide = wn(u * 4., 4.) * .5 + wn(u * 9. + 3., 9.) * .3 + wn(u * 21., 21.) * .2;
        gl_FragColor = vec4((.55 + .45 * h(c)) * (.72 + .5 * grain) * mix(.28, 1., joint), wide, .42 + .24 * h(c + 9.) + grain * .16, 1.);
      }`,
  }));
  renderer.setRenderTarget(tile); renderer.render(mason, new T.Camera()); renderer.setRenderTarget(null); mason.geometry.dispose(); mason.material.dispose();
  const wet = 'float wetAt(sampler2D tile, vec2 p) { return smoothstep(.5, .62, texture2D(tile, p / 61.).g * .6 + texture2D(tile, p.yx / 23.).g * .4); }';
  const stone = glowing(new T.MeshStandardMaterial({ color: '#fff', roughness: 0.7 }), glowOf, shader => {
    shader.uniforms.tile = { value: tile.texture };
    shader.vertexShader = 'varying vec2 spot;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = (modelMatrix * vec4(position, 1.)).xz;');
    shader.fragmentShader = `uniform sampler2D tile; varying vec2 spot; ${wet}\n` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec4 slab = texture2D(tile, spot / 17.6); float wet = wetAt(tile, spot), ring = length(spot - vec2(0., -8.)), band = smoothstep(0., .03, abs(fract(ring / 11.) * 11. - .35) - .3);
        diffuseColor.rgb = mix(vec3(.055, .06, .085), vec3(.19, .195, .235) * slab.r, band) * mix(1., .5, wet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(slab.b, .17, wet);');
  });
  const floor = new T.Mesh(new T.PlaneGeometry(130, 130, 90, 90).rotateX(-Math.PI / 2), stone); floor.position.z = -15; scene.add(floor);
  let mirrored = false, mirror: Reflector | undefined;
  if (quality.mirror) {
    mirror = new Reflector(new T.PlaneGeometry(130, 130), {
      textureWidth: quality.mirror, textureHeight: Math.round(quality.mirror * 0.7), multisample: 0, clipBias: 0.003,
      shader: {
        name: 'wet', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tile: { value: tile.texture } },
        vertexShader: 'uniform mat4 textureMatrix; varying vec4 seen; varying vec3 here; void main() { seen = textureMatrix * vec4(position, 1.); here = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform sampler2D tDiffuse, tile; varying vec4 seen; varying vec3 here; ${wet}
          float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          void main() {
            float wet = wetAt(tile, here.xz), away = distance(cameraPosition, here), turn = h(gl_FragCoord.xy) * 6.283, blur = mix(.03, .0025, wet); vec3 sum = vec3(0.);
            vec2 at = seen.xy / seen.w + (texture2D(tile, here.xz / 5.).rg - .5) * mix(.03, .004, wet) * clamp(6. / away, .1, 1.);
            for (int i = 0; i < ${fine ? 14 : 6}; i++) { float k = float(i), r = sqrt((k + .5) / ${fine ? '14' : '6'}.) * blur; sum += min(texture2D(tDiffuse, at + vec2(cos(turn + k * 2.4) * .55, sin(turn + k * 2.4) * 2.2) * r).rgb, vec3(3.)); }
            float graze = pow(1. - max(normalize(cameraPosition - here).y, 0.), 3.), a = mix(.1 + .42 * graze, .28 + .7 * graze, wet) * exp(-away * .012);
            gl_FragColor = vec4(sum / ${fine ? '14' : '6'}., clamp(a, 0., .92));
            #include <colorspace_fragment>
          }`,
      },
    });
    const material = mirror.material as T.ShaderMaterial; material.transparent = true; material.depthWrite = false;
    if (!fine) mirror.camera.layers.set(SHINES);
    mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, 0.006, -15); scene.add(mirror);
    const draw = mirror.onBeforeRender;
    mirror.onBeforeRender = (...args) => { if (!mirrored) { mirrored = true; draw.apply(mirror, args); } };
  }

  // ---------------------------------------------------------------- the corners
  const graphite = glowing(matte('#2b3147', 0.5, 0.3), glowOf), pale = glowing(matte('#454d68', 0.42, 0.25, { side: T.DoubleSide }), glowOf), dark = matte('#1b2032', 0.34, 0.55);
  const arch = (r: number, inner: number) => {
    const curve = (q: number) => Array.from({ length: 41 }, (_, i) => new T.Vector2(Math.cos(i / 40 * Math.PI) * q, Math.sin(i / 40 * Math.PI) * q * 1.02));
    return new T.ExtrudeGeometry(new T.Shape([...curve(r), ...curve(inner).reverse()]), { depth: 0.42, bevelEnabled: false });
  };
  const arc = (r: number) => new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 31 }, (_, i) => at(Math.cos(i / 30 * Math.PI) * r, Math.sin(i / 30 * Math.PI) * r * 1.02, 0))), 60, 0.018, 5);
  const stages = corners.map((corner, i) => {
    const stage = new T.Group(); stage.position.set(corner.x, 0, corner.z); stage.rotation.y = heading(corner); stage.scale.setScalar(corner.s); scene.add(stage);
    const steps = new T.Group(), shell = new T.Group(); stage.add(steps, shell);
    for (let q = 0; q < 3; q++) {
      const r = 2.85 - q * 0.3;
      put(steps, new T.CylinderGeometry(r, r + 0.03, 0.17, fine ? 72 : 40), graphite, 0, 0.085 + q * 0.17, 0);
      put(steps, new T.TorusGeometry(r + 0.012, 0.012, 5, fine ? 96 : 56), lit(corner.tint, q === 2 ? 1.6 : 0.75), 0, 0.155 + q * 0.17, 0, Math.PI / 2);
    }
    put(steps, new T.CylinderGeometry(1.47, 1.47, 0.012, 56), lit(corner.tint, 0.6), 0, 0.52, 0);
    put(steps, new T.TorusGeometry(0.88, 0.01, 5, 56), lit('#ffffff', 1.2), 0, 0.53, 0, Math.PI / 2);
    // A free corner wears a stepped band shell. It folds away for a host, who is taller than it.
    for (let q = 0; q < 6; q++) {
      const r = 2.95 - q * 0.34;
      put(shell, arch(r, r - 0.37), pale, 0, 0.35, -0.35 - q * 0.4);
      if (q % 2 === 0) put(shell, arc(r - 0.372), lit(corner.tint, q ? 1.1 : 1.8), 0, 0.35, 0.1 - q * 0.4);
    }
    bake(steps); bake(shell); shine(steps); shine(shell);
    const sign = surface(fine ? 1400 : 1000, fine ? 300 : 214);
    const board = new T.Mesh(new T.PlaneGeometry(4.7, 1.007), new T.MeshBasicMaterial({ map: sign.map, transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, color: '#e8eeff' }));
    board.renderOrder = 6; stage.add(shine(board));
    const p = at(0, 2.2, 0.2).applyMatrix4(stage.matrixWorld.compose(stage.position, stage.quaternion, stage.scale));
    const air = halo(p.x, p.y, p.z, 11 * corner.s, 9 * corner.s, corner.tint, 0.1), holo = hologram(stage, corner.tint, fine);
    shine(holo.root);
    return { stage, shell, board, sign, holo, air, hall: null as Hall | null, open: 1, drawn: '', lamp: glowOf.lamps.value[i], corner };
  });
  const write = (index: number) => {
    const { sign, hall, corner, drawn } = stages[index], top = hall ? hall.title : words.free, below = hall ? `${hall.name}   ${words.here(hall.here)}` : words.host;
    if (drawn === top + below) return;
    stages[index].drawn = top + below;
    const k = sign.ctx, w = sign.ctx.canvas.width / 1400;
    k.setTransform(w, 0, 0, w, 0, 0); k.clearRect(0, 0, 1400, 300); k.textBaseline = 'middle'; k.textAlign = 'center'; k.shadowColor = corner.tint;
    k.font = '800 104px Manrope, system-ui'; k.shadowBlur = 34; k.fillStyle = '#fff'; k.fillText(top, 700, 110, 1360);
    k.font = '600 62px Manrope, system-ui'; k.shadowBlur = 12; k.fillStyle = '#e3ebff'; k.fillText(below, 700, 226, 1360);
    sign.map.needsUpdate = true;
  };
  stages.forEach((_, i) => write(i));
  void document.fonts?.load('800 104px Manrope').then(() => stages.forEach((stage, i) => { stage.drawn = ''; write(i); })).catch(() => undefined);

  // ---------------------------------------------------------------- the town hall
  const hall = new T.Group(); hall.position.z = -60; hall.scale.setScalar(1.75); scene.add(hall);
  {
    const wall = matte('#8b92c0', 0.6), step = matte('#6a72a4', 0.65), iron = matte('#2a3050', 0.4, 0.5), ice = '#6fd8ff', violet = '#b18cff', win = lit('#ffab4d', 1.15), door = lit('#ffc071', 1.25);
    for (let i = 0; i < 6; i++) { put(hall, block(19 - i * 0.7, 0.24, 7.6 - i * 0.7, 0.04), step, 0, 0.12 + i * 0.24, 0); put(hall, new T.BoxGeometry(19 - i * 0.7, 0.025, 0.025), lit(i % 2 ? violet : ice, 0.9), 0, 0.2 + i * 0.24, 3.81 - i * 0.35); }
    put(hall, block(14, 5.4, 4.4, 0.06), matte('#5c6390', 0.7), 0, 4.1, -0.6);
    for (let i = -3; i <= 3; i++) for (const y of [3, 5.1]) if (i || y > 4) {
      put(hall, block(0.95, 1.25, 0.1, 0.08), i % 2 ? win : door, i * 1.86, y, 1.6);
      put(hall, new T.BoxGeometry(0.05, 1.25, 0.14), iron, i * 1.86, y, 1.62); put(hall, new T.BoxGeometry(0.95, 0.05, 0.14), iron, i * 1.86, y, 1.62);
    }
    put(hall, block(1.7, 2.8, 0.1, 0.2), door, 0, 2.8, 1.6);
    for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 1.86; put(hall, new T.CylinderGeometry(0.29, 0.35, 4.9, 20), wall, x, 3.9, 2.2); for (const y of [1.55, 6.42]) put(hall, block(0.95, 0.24, 0.95, 0.04), wall, x, y, 2.2); }
    put(hall, block(15, 0.85, 5.6, 0.06), wall, 0, 6.95, 0); put(hall, new T.BoxGeometry(15.05, 0.05, 0.05), lit(ice, 1.4), 0, 7.4, 2.82); put(hall, new T.BoxGeometry(15.05, 0.05, 0.05), lit(violet, 1.4), 0, 6.53, 2.82);
    const roof = new T.Shape([new T.Vector2(-7.7, 0), new T.Vector2(7.7, 0), new T.Vector2(0, 2.3)]);
    put(hall, new T.ExtrudeGeometry(roof, { depth: 5.4, bevelEnabled: false }), wall, 0, 7.42, -2.7);
    for (const s of [-1, 1]) put(hall, new T.BoxGeometry(8.05, 0.06, 0.06), lit(s < 0 ? violet : ice, 1.5), s * 3.85, 8.6, 2.76, 0, 0, -s * 0.29);
    put(hall, block(3.1, 5, 3.1, 0.08), wall, 0, 11, -0.6); put(hall, block(3.6, 0.3, 3.6, 0.05), step, 0, 13.6, -0.6);
    put(hall, new T.ConeGeometry(2.4, 3, 4).rotateY(Math.PI / 4), matte('#3b4684', 0.5, 0.3), 0, 15.2, -0.6); put(hall, new T.SphereGeometry(0.13, 12, 10), lit(ice, 2), 0, 17, -0.6);
    put(hall, new T.TorusGeometry(1.2, 0.06, 8, 48), lit(ice, 1.5), 0, 11.6, 0.98);
    bake(hall);
    const name = surface(1024, 92); name.ctx.fillStyle = '#1a1f3c'; name.ctx.font = '800 74px Manrope, system-ui'; name.ctx.textAlign = 'center'; name.ctx.textBaseline = 'middle'; name.ctx.letterSpacing = '26px'; name.ctx.fillText('TOWN HALL', 512, 48);
    put(hall, new T.PlaneGeometry(9, 0.8), new T.MeshBasicMaterial({ map: name.map, transparent: true }), 0, 6.96, 2.82);
    // The clock on the tower tells the right time.
    const face = surface(256, 256), c = face.ctx, now = new Date(), hand = (turn: number, long: number, wide: number) => { c.lineWidth = wide; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.sin(turn) * long, 128 - Math.cos(turn) * long); c.stroke(); };
    c.fillStyle = '#fff3dc'; c.beginPath(); c.arc(128, 128, 125, 0, 7); c.fill(); c.strokeStyle = '#1b2145'; c.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.lineWidth = i % 3 ? 4 : 7; c.beginPath(); c.moveTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); c.lineTo(128 + Math.sin(a) * 98, 128 - Math.cos(a) * 98); c.stroke(); }
    hand((now.getHours() % 12 + now.getMinutes() / 60) * Math.PI / 6, 56, 9); hand(now.getMinutes() * Math.PI / 30, 90, 6);
    put(hall, new T.CircleGeometry(1.15, 40), new T.MeshBasicMaterial({ map: face.map }), 0, 11.6, 0.97);
    shine(hall);
  }
  // The windows light the front of the building and the steps.
  const front = new T.PointLight('#ffa868', 720, 60, 1.75); front.position.set(0, 7, -40); scene.add(front);
  halo(0, 10, -54, 46, 22, '#ffa860', 0.1); halo(0, 20, -56, 12, 12, '#ffd9a0', 0.16);

  // ---------------------------------------------------------------- trees and lamps
  const leaf = surface(256, 256), l = leaf.ctx;
  for (let i = 0; i < 90; i++) { const a = roll() * 6.28, r = Math.sqrt(roll()) * 100; l.save(); l.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); l.rotate(roll() * 6.28); l.fillStyle = `hsl(${105 + roll() * 45} ${26 + roll() * 20}% ${22 + roll() * 26}%)`; l.beginPath(); l.ellipse(0, 0, 6 + roll() * 5, 15 + roll() * 7, 0, 0, 7); l.fill(); l.restore(); }
  const trees: [number, number, number][] = [];
  for (const [n, rx, rz, big] of [[34, 41, 36, 1.55], [40, 47, 42, 1.95], [44, 54, 49, 2.4]]) for (let i = 0; i < n; i++) {
    const a = (i + (big > 1.9 ? 0.5 : 0)) / n * 6.283 + (roll() - 0.5) * 0.06, x = Math.sin(a) * rx, z = ground.z + Math.cos(a) * rz;
    if (z > -36 || Math.abs(x) > 21) trees.push([x + (roll() - 0.5) * 2, z + (roll() - 0.5) * 2, big * (0.85 + roll() * 0.35)]);
  }
  const each = fine ? 240 : 90, thick = fine ? 1 : 1.5, pose = new T.Object3D(), bulbsEach = fine ? 40 : 16;
  const leaves = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshLambertMaterial({ map: leaf.map, alphaTest: 0.45, side: T.DoubleSide, emissive: '#1d2f22', emissiveMap: leaf.map, emissiveIntensity: 1.1 }), trees.length * each);
  const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.035, 5, 4), lit('#ffc98a', 1.9), trees.length * bulbsEach);
  const wood = new T.Group(), bark = matte('#3b3038', 0.9); let li = 0, bi = 0;
  for (const [x, z, s] of trees) {
    put(wood, new T.CylinderGeometry(0.09 * s, 0.19 * s, 2.5 * s, 8), bark, x, 1.5 * s, z);
    for (let q = 0; q < 5; q++) { const a = q * 1.26; put(wood, new T.CylinderGeometry(0.03 * s, 0.08 * s, 1.7 * s, 5), bark, x + Math.cos(a) * 0.5 * s, 3.2 * s, z + Math.sin(a) * 0.5 * s, Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65); }
    for (let q = 0; q < each; q++) {
      const lobe = q % 6, la = lobe * 1.05, u = roll() * 2 - 1, a = roll() * 6.283, r = 0.78 + roll() * 0.3, m = Math.sqrt(1 - u * u);
      pose.position.set(x + ((lobe ? Math.cos(la) : 0) + Math.cos(a) * m * r) * s, ((lobe ? 3.6 + lobe % 2 * 0.45 : 4.6) + u * r * 0.8) * s, z + ((lobe ? Math.sin(la) : 0) + Math.sin(a) * m * r) * s);
      pose.rotation.set(roll() * 3, roll() * 6, roll() * 3); pose.scale.setScalar((0.6 + roll() * 0.45) * s * thick); pose.updateMatrix(); leaves.setMatrixAt(li++, pose.matrix);
      if (q < bulbsEach) { pose.position.lerp(at(x, 3.8 * s, z), -0.06); pose.scale.setScalar(1); pose.updateMatrix(); bulbs.setMatrixAt(bi++, pose.matrix); }
    }
  }
  leaves.frustumCulled = bulbs.frustumCulled = false; bake(wood); scene.add(shine(leaves), shine(bulbs), wood);
  const posts = new T.Group();
  for (const [x, z] of [[-7.6, 5.5], [8.5, 1.8], [-13.5, -7.5], [10.2, -16], [-4.5, -20], [20, -18], [-25, -17], [4.6, -34], [-15, -34], [27, -8], [-29, -8], [13.5, 6]]) {
    put(posts, block(0.12, 4.4, 0.12, 0.03), dark, x, 2.2, z); put(posts, block(0.9, 0.07, 0.2, 0.02), dark, x + 0.34, 4.38, z); put(posts, block(0.72, 0.02, 0.13, 0.008), lit('#ffd9ae', 3), x + 0.38, 4.335, z);
    halo(x + 0.38, 4.25, z, 2.6, 2.2, '#ffcf9c', 0.5); halo(x + 0.38, 0.6, z, 5, 3, '#ffcf9c', 0.1);
  }
  const lawn = new T.Shape().absellipse(0, 0, 80, 80, 0, 6.2832), hole = new T.Path().absellipse(0, 0, 37, 32, 0, 6.2832, true); lawn.holes.push(hole);
  put(posts, new T.ExtrudeGeometry(lawn, { depth: 0.22, bevelEnabled: false, curveSegments: 72 }), matte('#2f5a3a', 1), 0, 0.22, ground.z, Math.PI / 2);
  put(posts, new T.TubeGeometry(new T.CatmullRomCurve3(new T.EllipseCurve(0, 0, 37, 32).getPoints(90).slice(0, -1).map(v => at(v.x, 0.1, v.y + ground.z)), true), 220, 0.03, 5), lit('#ffc48a', 1.4));
  put(posts, new T.BoxGeometry(24, 0.26, 40), matte('#2b3147', 0.5, 0.3), 0, 0.125, -64);
  bake(posts); scene.add(shine(posts));

  return {
    glow: glowOf, stages,
    /** Who is hosting where. */
    halls(halls: (Hall | null)[]) {
      stages.forEach((stage, i) => { stage.hall = halls[i] ?? null; stage.holo.on = !!stage.hall; write(i); });
    },
    tick(time: number, dt: number, pixels: number) {
      mirrored = false;
      for (const stage of stages) {
        stage.open += ((stage.hall ? 0 : 1) - stage.open) * (1 - Math.exp(-3 * dt));
        const { open } = stage;
        stage.shell.visible = open > 0.02; stage.shell.scale.set(1, Math.max(open, 0.001), 1);
        stage.board.position.set(0, T.MathUtils.lerp(7.75, 4.12, open), 0.3);
        stage.lamp.w = T.MathUtils.lerp(1, 0.35, open); stage.air.material.opacity = T.MathUtils.lerp(0.2, 0.09, open);
        stage.holo.tick(time, dt, pixels);
      }
    },
    /** Turns the reflections off on a device that cannot keep up. */
    dull() { mirror?.removeFromParent(); mirror?.dispose(); mirror = undefined; },
    dispose() { mirror?.dispose(); tile.dispose(); sheen.dispose(); stages.forEach(({ holo }) => holo.dispose()); },
  };
}
