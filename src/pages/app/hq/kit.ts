import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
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

/** One finish for everything solid: each piece brings its own colour, and how rough and how metal it is, so a whole room is one draw. */
let paint: T.MeshStandardMaterial | undefined;
export const painted = () => {
  if (paint) return paint;
  paint = new T.MeshStandardMaterial({ vertexColors: true });
  paint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 finish; varying vec2 made;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmade = finish;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 made;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = made.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = made.y;');
  };
  return paint;
};
/** Whether a material is nothing but a colour and a finish. */
const isPlain = (material: T.Material): material is T.MeshStandardMaterial => material.type === 'MeshStandardMaterial' && material instanceof T.MeshStandardMaterial
  && !material.transparent && material.side === T.FrontSide && !material.map && !material.emissiveMap && !material.vertexColors && material.emissive.getHex() === 0;

/** Joins the plain meshes under `root` that share a material, and everything solid whatever its colour, so a furnished room draws in a handful of calls. */
export function bake(root: T.Object3D, deep = true) {
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert(), batches = new Map<string, { mesh: T.Mesh; shapes: T.BufferGeometry[]; old: T.Mesh[] }>();
  const collect = (object: T.Object3D) => {
    if (!(object instanceof T.Mesh) || object instanceof T.InstancedMesh || object.userData.airy || Array.isArray(object.material)) return;
    const solid = isPlain(object.material), key = (solid ? 'solid' : object.material.uuid) + object.castShadow;
    if (!batches.has(key)) batches.set(key, { mesh: object, shapes: [], old: [] });
    const flat = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
    flat.applyMatrix4(home.clone().multiply(object.matrixWorld));
    if (solid) {
      const { color, roughness, metalness } = object.material as T.MeshStandardMaterial, many = flat.attributes.position.count, tint = new Float32Array(many * 3), finish = new Float32Array(many * 2);
      for (let i = 0; i < many; i++) { color.toArray(tint, i * 3); finish[i * 2] = roughness; finish[i * 2 + 1] = metalness; }
      for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
      flat.setAttribute('color', new T.BufferAttribute(tint, 3)); flat.setAttribute('finish', new T.BufferAttribute(finish, 2));
    }
    batches.get(key)!.shapes.push(flat); batches.get(key)!.old.push(object);
  };
  if (deep) root.traverse(collect); else root.children.forEach(collect);
  for (const [key, { mesh, shapes, old }] of batches) {
    if (old.length < 2) { shapes[0].dispose(); continue; }
    const joined = new T.Mesh(mergeGeometries(shapes), key.startsWith('solid') ? painted() : mesh.material);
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

/** Draws the room with smooth edges once, then hands on a plain picture. Without this every effect after it smooths the edges again. */
export class RoomPass extends Pass {
  readonly smooth: T.WebGLRenderTarget;
  private copy = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { map: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 at; void main() { gl_FragColor = texture2D(map, at); }' }));
  constructor(private scene: T.Scene, private camera: T.Camera, samples: number) {
    super();
    this.needsSwap = false;
    this.smooth = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples });
  }
  setSize(width: number, height: number) { this.smooth.setSize(width, height); }
  render(renderer: T.WebGLRenderer, _next: T.WebGLRenderTarget, picture: T.WebGLRenderTarget) {
    renderer.setRenderTarget(this.smooth); renderer.clear(); renderer.render(this.scene, this.camera);
    (this.copy.material as T.ShaderMaterial).uniforms.map.value = this.smooth.texture;
    renderer.setRenderTarget(picture); this.copy.render(renderer);
  }
  dispose() { this.smooth.dispose(); (this.copy.material as T.Material).dispose(); this.copy.dispose(); }
}
