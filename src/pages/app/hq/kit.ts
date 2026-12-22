import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const at = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
/** How much of the way to go this frame, the same at any frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Repeatable random numbers, so the office looks the same on every visit. */
export function dice(seed: number) {
  return (from: number, to: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (to - from);
  };
}

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return { ctx, map };
}
export function paint(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const { ctx, map } = surface(width, height);
  draw(ctx);
  if (repeat) { map.wrapS = map.wrapT = T.RepeatWrapping; map.repeat.set(...repeat); }
  return map;
}

export const matte = (color: T.ColorRepresentation, roughness = 0.7, metalness = 0, more?: T.MeshStandardMaterialParameters) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...more });
export const lit = (color: string, power: number) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });
export const block = (w: number, h: number, d: number, radius: number) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.01, h / 2.01, d / 2.01));

/** Things that glow or let light through: they cast no shadow and take no contact shading. */
export const airy = (object: T.Object3D) => { object.userData.airy = true; return object; };

export function put(parent: T.Object3D, shape: T.BufferGeometry, material: T.Material | T.Material[], x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new T.Mesh(shape, material);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
  const first = Array.isArray(material) ? material[0] : material;
  mesh.castShadow = mesh.receiveShadow = !first.transparent && !(first instanceof T.MeshBasicMaterial);
  if (first.transparent) airy(mesh);
  parent.add(mesh);
  return mesh;
}

export type Pose = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; w?: number; h?: number; d?: number; color?: string };
export function many(parent: T.Object3D, shape: T.BufferGeometry, material: T.Material, poses: Pose[]) {
  const mesh = new T.InstancedMesh(shape, material, poses.length), pose = new T.Object3D(), tint = new T.Color();
  poses.forEach((p, i) => {
    pose.position.set(p.x ?? 0, p.y ?? 0, p.z ?? 0); pose.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0); pose.scale.set(p.w ?? 1, p.h ?? 1, p.d ?? 1);
    pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix);
    if (p.color) mesh.setColorAt(i, tint.set(p.color));
  });
  mesh.castShadow = mesh.receiveShadow = !(material instanceof T.MeshBasicMaterial);
  mesh.frustumCulled = false; parent.add(mesh);
  return mesh;
}

/** Joins the plain meshes under `root` that share a material, so a furnished room draws in a handful of calls. */
export function bake(root: T.Object3D, deep = true) {
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert(), batches = new Map<string, { mesh: T.Mesh; shapes: T.BufferGeometry[]; old: T.Mesh[] }>();
  const collect = (object: T.Object3D) => {
    if (!(object instanceof T.Mesh) || object instanceof T.InstancedMesh || object.userData.airy || Array.isArray(object.material)) return;
    const key = object.material.uuid + object.castShadow;
    if (!batches.has(key)) batches.set(key, { mesh: object, shapes: [], old: [] });
    const flat = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    flat.applyMatrix4(home.clone().multiply(object.matrixWorld));
    batches.get(key)!.shapes.push(flat); batches.get(key)!.old.push(object);
  };
  if (deep) root.traverse(collect); else root.children.forEach(collect);
  for (const { mesh, shapes, old } of batches.values()) {
    if (old.length < 2) { shapes[0].dispose(); continue; }
    const joined = new T.Mesh(mergeGeometries(shapes), mesh.material);
    joined.castShadow = mesh.castShadow; joined.receiveShadow = mesh.receiveShadow;
    old.forEach(part => { part.removeFromParent(); part.geometry.dispose(); });
    shapes.forEach(shape => shape.dispose());
    root.add(joined);
  }
}

/** A polished layer a hair above the floor with a soft reflection of the room. */
export function polish(width: number, depth: number, strength: number, compact: boolean) {
  const taps = compact ? 8 : 20;
  const layer = new Reflector(new T.PlaneGeometry(width, depth), {
    textureWidth: compact ? 384 : 1024, textureHeight: compact ? 384 : 640, multisample: 0, clipBias: 0.003, color: 0xffe8d6,
    shader: {
      name: 'polish',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: strength } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 spot; varying vec3 world;
        void main() { spot = textureMatrix * vec4(position, 1.); world = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float strength; varying vec4 spot; varying vec3 world;
        float noise(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
        void main() {
          vec2 uv = spot.xy / spot.w; vec3 sum = vec3(0.); float turn = noise(gl_FragCoord.xy) * 6.283;
          for (int i = 0; i < ${taps}; i++) {
            float k = float(i), r = sqrt((k + .5) / ${taps}.) * .019;
            sum += min(texture2D(tDiffuse, uv + vec2(cos(turn + k * 2.4), sin(turn + k * 2.4) * 1.8) * r).rgb, vec3(2.2));
          }
          float grazing = .12 + .88 * pow(1. - max(normalize(cameraPosition - world).y, 0.), 3.);
          gl_FragColor = vec4(sum / ${taps}. * color, clamp(strength * grazing, 0., 1.));
        }`,
    },
  });
  const material = layer.material as T.ShaderMaterial;
  material.transparent = true; material.depthWrite = false;
  layer.rotation.x = -Math.PI / 2; layer.position.y = 0.006; airy(layer);
  const draw = layer.onBeforeRender;
  let drawn = false;
  // One reflection per picture, however many passes look at the floor.
  layer.onBeforeRender = (...args) => { if (!drawn) { drawn = true; draw.apply(layer, args); } };
  return { layer, next: () => { drawn = false; } };
}

type Sky = { top: string; mid: string; low: string; sun: string; towards: [number, number, number]; cloud: number; tint: string; size: number };
export function sky({ top, mid, low, sun, towards, cloud, tint, size }: Sky) {
  const color = (value: string) => ({ value: new T.Color(value) });
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { top: color(top), mid: color(mid), low: color(low), sun: color(sun), tint: color(tint), towards: { value: at(...towards).normalize() }, cloud: { value: cloud }, time: { value: 0 } },
    vertexShader: 'varying vec3 ray; void main() { ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 ray; uniform vec3 top, mid, low, sun, tint, towards; uniform float cloud, time;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float layers(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
      void main() {
        vec3 v = normalize(ray); float y = max(v.y, 0.), s = max(dot(v, towards), 0.);
        vec3 c = mix(mix(low, mid, smoothstep(0., .2, y)), top, smoothstep(.12, .75, y));
        vec2 p = v.xz / (y + .16) * 1.5 + vec2(time * .006, 0.);
        float f = smoothstep(.46, .82, layers(p) + .12 * layers(p * 4.)) * cloud * smoothstep(0., .12, y);
        c = mix(c, mix(tint * mix(mid, vec3(1.), .35), sun * 1.3, pow(s, 5.) * .8), f);
        c += sun * (pow(s, 900.) * 14. * (1. - f * .7) + pow(s, 40.) * .5 + pow(s, 6.) * .22);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(size, 48, 32), material);
  dome.frustumCulled = false; dome.renderOrder = -5; airy(dome);
  return { dome, drift: (time: number) => { material.uniforms.time.value = time; } };
}

/** Paper bits thrown in the air. */
export function confetti(scene: T.Scene) {
  const limit = 500, mesh = new T.InstancedMesh(new T.PlaneGeometry(0.07, 0.11), new T.MeshBasicMaterial({ side: T.DoubleSide }), limit);
  const bits: { p: T.Vector3; v: T.Vector3; spin: number; life: number; color: string }[] = [], pose = new T.Object3D(), tint = new T.Color();
  const papers = ['#e2552c', '#ffd38a', '#3f7f92', '#fff3e0'];
  mesh.count = 0; mesh.frustumCulled = false; airy(mesh); scene.add(mesh);
  return {
    throwAt(from: T.Vector3, amount: number, power: number) {
      for (let i = 0; i < amount; i++) {
        const angle = Math.random() * 6.28, reach = Math.sqrt(Math.random()) * power;
        bits.push({ p: from.clone(), v: at(Math.cos(angle) * reach, (1 + Math.random()) * power * 0.8, Math.sin(angle) * reach), spin: Math.random() * 6, life: 1.7 + Math.random() * 1.7, color: papers[i % 4] });
      }
      if (bits.length > limit) bits.splice(0, bits.length - limit);
    },
    step(dt: number) {
      if (!bits.length && !mesh.count) return;
      for (let i = bits.length; i--;) {
        const bit = bits[i];
        bit.life -= dt; bit.spin += dt * 7; bit.v.y -= 4.3 * dt; bit.v.multiplyScalar(1 - dt * 0.9); bit.p.addScaledVector(bit.v, dt);
        if (bit.life <= 0 || bit.p.y < 0) bits.splice(i, 1);
      }
      bits.forEach((bit, i) => {
        pose.position.copy(bit.p); pose.rotation.set(bit.spin, bit.spin * 0.7, 0); pose.scale.setScalar(Math.min(1, bit.life * 2)); pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix); mesh.setColorAt(i, tint.set(bit.color));
      });
      mesh.count = bits.length; mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
