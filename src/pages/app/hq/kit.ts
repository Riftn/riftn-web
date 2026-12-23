import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const at = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
/** How much of the way to go this frame, the same at any frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  return { ctx, map };
}

/** Breaks text into at most `most` lines that fit, with dots where it had to stop. */
export function wrap(g: CanvasRenderingContext2D, text: string, room: number, most: number) {
  const lines: string[] = [], fits = (line: string) => g.measureText(line).width <= room;
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? line + ' ' + word : word;
    if (!line || fits(longer)) { line = longer; continue; }
    lines.push(line); line = word;
  }
  lines.push(line);
  const cut = lines.length > most, kept = lines.slice(0, most);
  return kept.map((full, i) => {
    let part = full;
    const dots = cut && i === most - 1;
    if (!dots && fits(part)) return part;
    while (part && !fits(part + '…')) part = part.slice(0, -1);
    return part.trimEnd() + '…';
  });
}

export const matte = (color: T.ColorRepresentation, roughness = 0.7, metalness = 0, more?: T.MeshStandardMaterialParameters) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...more });
export const lit = (color: string, power: number) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) });
export const block = (w: number, h: number, d: number, radius: number) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.01, h / 2.01, d / 2.01));

/** Things that glow or let light through: they cast no shadow and take no contact shading. */
export const airy = (object: T.Object3D) => { object.userData.airy = true; return object; };

/** A last pass that brings back fine edges, most where the picture is soft and least where it is already crisp. */
export const crisp = {
  name: 'crisp',
  uniforms: { tDiffuse: { value: null }, texel: { value: new T.Vector2(1, 1) }, amount: { value: 0.55 } },
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 texel; uniform float amount; varying vec2 at;
    void main() {
      vec3 e = texture2D(tDiffuse, at).rgb;
      vec3 a = texture2D(tDiffuse, at + vec2(0., texel.y)).rgb, b = texture2D(tDiffuse, at - vec2(0., texel.y)).rgb;
      vec3 c = texture2D(tDiffuse, at + vec2(texel.x, 0.)).rgb, d = texture2D(tDiffuse, at - vec2(texel.x, 0.)).rgb;
      vec3 low = min(e, min(min(a, b), min(c, d))), high = max(e, max(max(a, b), max(c, d)));
      vec3 w = -sqrt(clamp(min(low, 1. - high) / max(high, vec3(1e-3)), 0., 1.)) * mix(.125, .2, amount) * smoothstep(.03, .16, max(max(high.r - low.r, high.g - low.g), high.b - low.b));
      gl_FragColor = vec4(clamp((e + (a + b + c + d) * w) / (1. + 4. * w), 0., 1.), 1.);
    }`,
};

export function put(parent: T.Object3D, shape: T.BufferGeometry, material: T.Material | T.Material[], x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new T.Mesh(shape, material);
  mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
  const first = Array.isArray(material) ? material[0] : material;
  mesh.castShadow = mesh.receiveShadow = !first.transparent && !(first instanceof T.MeshBasicMaterial);
  if (first.transparent) airy(mesh);
  parent.add(mesh);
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
  const taps = compact ? 10 : 32;
  const layer = new Reflector(new T.PlaneGeometry(width, depth), {
    textureWidth: compact ? 384 : 1024, textureHeight: compact ? 384 : 640, multisample: 0, clipBias: 0.003, color: 0xdfe8ff,
    shader: {
      name: 'polish',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, strength: { value: strength } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 spot; varying vec3 world;
        void main() { spot = textureMatrix * vec4(position, 1.); world = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float strength; varying vec4 spot; varying vec3 world;
        float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
        void main() {
          vec2 uv = spot.xy / spot.w; vec3 sum = vec3(0.); float turn = noise(gl_FragCoord.xy) * 6.283;
          for (int i = 0; i < ${taps}; i++) {
            float k = float(i), r = sqrt((k + .5) / ${taps}.) * .012;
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

/** Paper bits thrown in the air. */
export function confetti(scene: T.Scene) {
  const limit = 500, mesh = new T.InstancedMesh(new T.PlaneGeometry(0.07, 0.11), new T.MeshBasicMaterial({ side: T.DoubleSide }), limit);
  const bits: { p: T.Vector3; v: T.Vector3; spin: number; life: number; color: string }[] = [], pose = new T.Object3D(), tint = new T.Color();
  const papers = ['#45faff', '#c591ff', '#5dffa8', '#f4f8ff'];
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
