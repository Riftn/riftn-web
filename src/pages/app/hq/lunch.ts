import * as T from 'three';
import { table } from './floor';
import { airy, at, bake, block, matte, put } from './kit';

/** Where each of them stands, and the way there from the middle of the room. Two can eat at once. */
export const places = [0, 1, 0, 1, 0, 0].map(side => side
  ? { spot: at(table.x - 0.62, 0, table.z + 0.42), by: [at(0.1, 0, 7.3), at(2.7, 0, 7.6)] }
  : { spot: at(table.x + 0.5, 0, table.z - 0.6), by: [at(0.1, 0, 6.1), at(3.6, 0, 5.9)] });

const nut = (size: number) => { const ring = new T.Shape(Array.from({ length: 6 }, (_, i) => new T.Vector2(Math.cos(i * Math.PI / 3) * size, Math.sin(i * Math.PI / 3) * size))); ring.holes.push(new T.Path().absarc(0, 0, size * 0.52, 0, Math.PI * 2)); return new T.ExtrudeGeometry(ring, { depth: size * 0.7, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2); };
const cog = (size: number, teeth: number, thick: number) => {
  const edge = new T.Shape(Array.from({ length: teeth * 4 }, (_, i) => { const r = i % 4 < 2 ? size : size * 0.82, a = i / (teeth * 4) * Math.PI * 2; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
  return new T.ExtrudeGeometry(edge, { depth: thick, bevelEnabled: false }).rotateX(-Math.PI / 2);
};
/** One bolt, head down. Also what goes from the bowl to the mouth. */
export function bolt(size = 1) {
  const group = new T.Group(), steel = matte(0xc9ced8, 0.24, 1);
  put(group, new T.CylinderGeometry(0.014 * size, 0.014 * size, 0.011 * size, 6), steel, 0, 0, 0);
  put(group, new T.CylinderGeometry(0.0065 * size, 0.0065 * size, 0.042 * size, 10), matte(0xa9b0bd, 0.35, 1), 0, 0.026 * size, 0);
  return group;
}

export function lunchTable(scene: T.Scene) {
  const root = new T.Group(), top = 1; root.position.set(table.x, 0, table.z);
  const dark = matte(0x1b2130, 0.35, 0.5), steel = matte(0xc4cad3, 0.18, 1), white = matte(0xe9edf5, 0.3), brass = matte(0xc79a4b, 0.28, 1), copper = matte(0xb8693f, 0.3, 1), rust = matte(0x7a4a34, 0.75, 0.4), oil = matte(0x120d0a, 0.06, 0.2), green = matte(0x3f8f5a, 0.5);
  put(root, new T.CylinderGeometry(0.62, 0.62, 0.035, 48), dark, 0, top, 0); put(root, new T.TorusGeometry(0.62, 0.012, 8, 56).rotateX(Math.PI / 2), steel, 0, top, 0);
  put(root, new T.CylinderGeometry(0.045, 0.045, top, 20), steel, 0, top / 2, 0); put(root, new T.CylinderGeometry(0.34, 0.38, 0.03, 40), dark, 0, 0.015, 0);
  const y = top + 0.0175, seed = (n: number) => { const s = Math.sin(n * 91.7) * 4371.3; return s - Math.floor(s); };
  // A bowl of nuts and bolts.
  put(root, new T.LatheGeometry([[0, 0], [0.07, 0], [0.13, 0.06], [0.137, 0.062], [0.075, -0.006], [0, -0.006]].map(([r, h]) => new T.Vector2(r, h + 0.008)), 36), white, 0.02, y, -0.02);
  for (let i = 0; i < 26; i++) {
    const a = seed(i) * 6.28, r = Math.sqrt(seed(i + 50)) * 0.092, h = y + 0.03 + (0.09 - r) * 0.32 + seed(i + 9) * 0.012, px = 0.02 + Math.cos(a) * r, pz = -0.02 + Math.sin(a) * r;
    if (i % 2) put(root, nut(0.017), i % 3 ? steel : brass, px, h, pz, seed(i + 3) * 1.2, a, 0);
    else { const one = bolt(1.1); one.position.set(px, h, pz); one.rotation.set(1.2 + seed(i), a, seed(i + 4)); root.add(one); }
  }
  // A burger: two cogs, with a slice of copper and a leaf of circuit board between them.
  put(root, new T.CylinderGeometry(0.115, 0.1, 0.012, 32), white, 0.3, y + 0.006, 0.17);
  put(root, cog(0.07, 12, 0.022), brass, 0.3, y + 0.012, 0.17); put(root, block(0.13, 0.007, 0.12, 0.003), green, 0.3, y + 0.038, 0.17, 0, 0.5); put(root, new T.CylinderGeometry(0.063, 0.063, 0.014, 28), rust, 0.3, y + 0.05, 0.17); put(root, new T.CylinderGeometry(0.068, 0.068, 0.006, 28), copper, 0.3, y + 0.06, 0.17); put(root, cog(0.07, 12, 0.024), brass, 0.3, y + 0.064, 0.17, 0, 0.2);
  // Springs with washers, on a plate.
  put(root, new T.CylinderGeometry(0.115, 0.1, 0.012, 32), white, -0.27, y + 0.006, 0.2);
  for (let k = 0; k < 3; k++) {
    const coil = new T.CatmullRomCurve3(Array.from({ length: 50 }, (_, i) => at(Math.cos(i * 0.9) * 0.014, i * 0.0026, Math.sin(i * 0.9) * 0.014)));
    put(root, new T.TubeGeometry(coil, 90, 0.0028, 6), k === 1 ? copper : steel, -0.31 + k * 0.04, y + 0.03, 0.14, Math.PI / 2, 0, 0.2 * k);
  }
  for (let k = 0; k < 4; k++) put(root, new T.TorusGeometry(0.016, 0.005, 6, 20).rotateX(Math.PI / 2), brass, -0.33 + k * 0.032, y + 0.018, 0.255);
  // Two glasses of oil.
  for (const [cx, cz] of [[-0.26, -0.16], [0.3, -0.16]]) {
    put(root, new T.CylinderGeometry(0.034, 0.03, 0.082, 24), oil, cx, y + 0.041, cz);
    put(root, new T.CylinderGeometry(0.037, 0.032, 0.11, 24, 1, true), new T.MeshPhysicalMaterial({ color: 0xcfe2f2, roughness: 0.05, transparent: true, opacity: 0.22, side: T.DoubleSide, depthWrite: false }), cx, y + 0.055, cz);
    put(root, new T.CylinderGeometry(0.003, 0.003, 0.15, 8), copper, cx + 0.012, y + 0.085, cz, 0.18, 0, -0.2);
  }
  scene.add(root); bake(root);
}

/** A cigarette with a glowing end, and a thread of smoke that rises from wherever that is. */
export function cigarette() {
  const stick = new T.Group();
  put(stick, new T.CylinderGeometry(0.0055, 0.0055, 0.055, 10).rotateX(Math.PI / 2), matte(0xf3f1ea, 0.8), 0, 0, 0.0275);
  put(stick, new T.CylinderGeometry(0.0057, 0.0057, 0.02, 10).rotateX(Math.PI / 2), matte(0xc98d4a, 0.8), 0, 0, -0.008);
  const ember = put(stick, new T.SphereGeometry(0.0062, 10, 8), new T.MeshBasicMaterial({ color: new T.Color(0xff5a1c).multiplyScalar(2.4) }), 0, 0, 0.056);
  return { stick, ember };
}
export function wisp(scene: T.Scene) {
  const many = 34, shape = new T.BufferGeometry(), age = new Float32Array(many).fill(9), spots = new Float32Array(many * 3), seeds = Float32Array.from({ length: many }, () => Math.random());
  shape.setAttribute('position', new T.BufferAttribute(spots, 3)); shape.setAttribute('age', new T.BufferAttribute(age, 1)); shape.setAttribute('seed', new T.BufferAttribute(seeds, 1));
  const material = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tall: { value: 700 } },
    vertexShader: `uniform float tall; attribute float age, seed; varying float left;
      void main() { float t = min(age / 3.4, 1.); left = age > 3.4 ? 0. : smoothstep(0., .08, t) * pow(1. - t, 1.6);
        vec3 p = position; p.y += age * .17; p.x += sin(age * 1.7 + seed * 6.28) * .05 * t; p.z += cos(age * 1.3 + seed * 5.) * .04 * t;
        vec4 eye = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * eye; gl_PointSize = left <= 0. ? 0. : tall * (.022 + .15 * t) / max(.3, -eye.z); }`,
    fragmentShader: 'varying float left; void main() { float soft = smoothstep(.5, .05, length(gl_PointCoord - .5)); gl_FragColor = vec4(vec3(.8, .85, .92), soft * left * .3); }' });
  const cloud = new T.Points(shape, material); cloud.frustumCulled = false; cloud.visible = false; scene.add(airy(cloud));
  let next = 0, since = 0;
  return {
    /** `from` is the glowing end, while there is one. */
    step(dt: number, from: T.Vector3 | undefined, tall: number) {
      let any = false; since += dt;
      for (let i = 0; i < many; i++) { age[i] += dt; if (age[i] < 3.4) any = true; }
      if (from && since > 0.1) { since = 0; from.toArray(spots, next * 3); age[next] = 0; next = (next + 1) % many; any = true; }
      cloud.visible = any; material.uniforms.tall.value = tall;
      if (any) { shape.attributes.age.needsUpdate = true; shape.attributes.position.needsUpdate = true; }
    },
  };
}
