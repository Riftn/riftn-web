import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { haze, thin } from './light';
import type { Shapes } from './many';
import { YARN } from './wraps';

/** Who has something on their head already: a scarf, a cap, a hood. */
const BARE = [4, 21, 22];
/** A woolly hat, one with a bobble, and the red one with the white one. */
export const HATS = 3;
const HEAD = 5, ROUND = 18, UP = 9, LOW = -0.35, STEP = (Math.PI / 2 - LOW) / (UP - 1);

/**
 * How far a head goes, hair and all, from a point between the ears: `ROUND` ways
 * round, `UP` ways up. A hat is that with a little on top, so it sits on everybody.
 */
function measured(shape: T.BufferGeometry, from: number, to: number, tall: number) {
  const { spot, joint, weight } = shape.attributes, points: T.Vector3[] = [], eyes = new T.Vector3(); let seen = 0;
  for (let i = from; i < to; i++) {
    const kind = Math.floor((spot.getW(i) * 32767) / 5400 + 0.00005); if (kind !== 1 && kind !== 2 && kind !== 5) continue;
    let held = 0; for (let k = 0; k < 4; k++) if (joint.getComponent(i, k) === HEAD) held += weight.getComponent(i, k);
    if (held < 0.5) continue;
    const at = new T.Vector3(spot.getX(i), spot.getY(i), spot.getZ(i)).multiplyScalar(tall); if (kind === 5) { eyes.add(at); seen++; } else points.push(at);
  }
  eyes.divideScalar(seen || 1); const middle = new T.Vector3(0, eyes.y + 0.012, eyes.z - 0.088), far = new Float32Array(ROUND * UP), way = new T.Vector3();
  const ways = Array.from(far, (_, i) => new T.Vector3().setFromSphericalCoords(1, Math.PI / 2 - LOW - Math.floor(i / ROUND) * STEP, (i % ROUND) / ROUND * Math.PI * 2));
  for (const point of points) { const long = way.copy(point).sub(middle).length(); way.divideScalar(long); ways.forEach((to_, i) => { const near = to_.dot(way); if (near > 0.94) far[i] = Math.max(far[i], long * near); }); }
  // Single locks don't make a dent in wool.
  const soft = far.map((_, i) => { const row = Math.floor(i / ROUND) * ROUND, on = i % ROUND; return Math.max(far[i] - 0.004, (far[i] * 2 + far[row + (on + 1) % ROUND] + far[row + (on + ROUND - 1) % ROUND]) / 4); });
  const reach = (round: number, up: number) => {
    const x = ((round / (Math.PI * 2) % 1) + 1) % 1 * ROUND, y = Math.min(UP - 1.001, Math.max(0, (up - LOW) / STEP)), i = Math.floor(x) % ROUND, j = Math.floor(y), a = x - Math.floor(x), b = y - j, get = (p: number, q: number) => soft[q * ROUND + p % ROUND];
    return (get(i, j) * (1 - a) + get(i + 1, j) * a) * (1 - b) + (get(i, j + 1) * (1 - a) + get(i + 1, j + 1) * a) * b;
  };
  return { middle, reach, wide: Math.max(...soft.slice(ROUND * 2)) };
}

/** One hat on one head. `part`: 0 the brim, 1 the hat, 2 the bobble, and three more for the red one. */
function hat({ middle, reach }: ReturnType<typeof measured>, kind: number, side: number) {
  const at: number[] = [], part: number[] = [], sides: number[] = [], tip = new T.Vector3(), santa = kind === 2;
  const low = (round: number) => Math.atan2(0.004 + 0.021 * Math.cos(round), reach(round, 0.05));
  // Up the side of the head: how far above the brim, how thick, and what part.
  const rings: [number, number, number][] = santa ? [[0, 0, 0], [0.01, 0.012, 0], [0.15, 0.0175, 0], [0.31, 0.014, 0], [0.38, 0.005, 0], [0.39, 0.004, 1], [0.7, 0.007, 1]] : [[0, 0, 0], [0.01, 0.008, 0], [0.2, 0.0115, 0], [0.42, 0.01, 0], [0.45, 0.004, 0], [0.46, 0.004, 1], [0.7, 0.007, 1], [0.95, 0.01, 1], [1.2, 0.015, 1], [1.42, 0.018, 1]];
  const spot = new T.Vector3(), ring = (put: (round: number) => T.Vector3, which: number) => { for (let i = 0; i <= ROUND; i++) { const p = put(i / ROUND * Math.PI * 2); at.push(p.x, p.y, p.z); part.push(which + (santa ? 3 : 0)); } };
  for (const [up, thick, which] of rings) ring(round => { const high = Math.min(1.5, low(round) + up); return spot.setFromSphericalCoords(reach(round, high) + thick, Math.PI / 2 - high, round).add(middle); }, which);
  const top = reach(0, 1.5);
  if (santa) {
    // The rest of it folds over and hangs down behind one ear.
    const line = new T.CatmullRomCurve3([[0, top * 0.74, -0.012], [0.018, top + 0.018, -0.026], [0.07, top + 0.024, -0.06], [0.118, top - 0.035, -0.096], [0.13, top - 0.115, -0.112]].map(([x, y, z]) => new T.Vector3(x * side, y, z).add(middle)));
    for (let s = 0; s < 6; s++) {
      const t = 0.12 + s * 0.17, on = line.getPoint(t), along = line.getTangent(t), aside = new T.Vector3(0, 0, 1).addScaledVector(along, -along.z).normalize(), across = new T.Vector3().crossVectors(along, aside), wide = 0.078 * (1 - t) ** 0.9 + 0.01;
      ring(round => {
        // Where it folds it lies on the head, not in it.
        const out = spot.copy(on).addScaledVector(aside, Math.cos(round) * wide * 1.1).addScaledVector(across, Math.sin(round) * wide).sub(middle), long = out.length();
        return out.setLength(Math.max(long, reach(Math.atan2(out.x, out.z), Math.asin(out.y / long)) + 0.006)).add(middle);
      }, 1);
    }
    line.getPoint(1, tip);
  } else { tip.set(0, top + 0.022, 0).add(middle); ring(() => spot.copy(tip), 1); tip.y += 0.022; }
  const lines = at.length / 3 / (ROUND + 1);
  for (let j = 0; j < lines - 1; j++) for (let i = 0; i < ROUND; i++) { const a = j * (ROUND + 1) + i, b = a + ROUND + 1; sides.push(a, a + 1, b + 1, a, b + 1, b); }
  const cap = new T.BufferGeometry(); cap.setAttribute('position', new T.Float32BufferAttribute(at, 3)); cap.setAttribute('part', new T.Float32BufferAttribute(part, 1)); cap.setIndex(sides); cap.computeVertexNormals();
  // Both ends of a ring are one place.
  const n = cap.attributes.normal, a = new T.Vector3(), b = new T.Vector3(); for (let j = 0; j < lines; j++) { const i = j * (ROUND + 1); a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, i + ROUND)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(i + ROUND, a.x, a.y, a.z); }
  if (!kind) return cap;
  const ball = new T.SphereGeometry(santa ? 0.03 : 0.033, 10, 7).translate(tip.x, tip.y, tip.z); ball.deleteAttribute('uv'); ball.setAttribute('part', new T.Float32BufferAttribute(new Array(ball.attributes.position.count).fill(santa ? 5 : 2), 1));
  return mergeGeometries([cap, ball]);
}

/** Every hat on every head. `fits`: who has room for one. */
export function hats(shape: T.BufferGeometry, counts: number[], tall: number): Shapes & { fits: boolean[] } {
  const all: T.BufferGeometry[] = [], fits: boolean[] = []; let base = 0;
  for (const count of counts) { const head = measured(shape, base, base + count, tall); base += count; fits.push(head.wide < 0.15 && !BARE.includes(fits.length)); for (let kind = 0; kind < HATS; kind++) all.push(hat(head, kind, fits.length % 2 ? 1 : -1)); }
  const starts: number[] = [], sizes: number[] = []; let at = 0; for (const { index } of all) { starts.push(at); sizes.push(index!.count); at += index!.count; }
  const geometry = mergeGeometries(all); geometry.setIndex(new T.BufferAttribute(new Uint32Array(geometry.index!.array), 1)); geometry.setAttribute('lay', geometry.attributes.position);
  return { geometry, starts, sizes, fits };
}

/** Goes before the moves of a body: a hat hangs on one bone, and further off it shrinks into the hair until nobody sees it go. */
export const HUNG = `attribute vec3 lay; vec4 spot = vec4(0.); const vec4 joint = vec4(${HEAD}., 0., 0., 0.), weight = vec4(1., 0., 0., 0.); const float lid = 0.;`;

/** `body` moves the corners as it does those of a head, and nobody wears a hat more than `most` metres away. */
export const woolly = (shared: Record<string, T.IUniform>, body: string, lot: number, most: number) => new T.ShaderMaterial({
  uniforms: { ...shared, lot: { value: lot } }, side: T.DoubleSide,
  vertexShader: `${body} attribute float part; ${YARN}
    varying vec3 vAt, vN, vLay; varying float vPart; flat varying vec3 vOne, vTwo; flat varying vec4 vWarm, vHolo, vBeside; flat varying float vStripes;
    void main() {
      person = float(listed(listed(lot + which) + gl_InstanceID)); vec4 stand = cell(0), dye = cell(3); vWarm = cell(4); vHolo = cell(5); vBeside = cell(6);
      vec3 seed = fract(sin(dot(dye.rgb, vec3(39.4, 12.9, 78.2)) + vec3(1.7, 4.1, 8.3)) * 4375.85);
      spot = vec4(mix(vec3(0., 1.68, -.02), lay, clamp((${most.toFixed(1)} - distance(cameraPosition.xz, stand.xy)) / 6., 0., 1.)) / tall, 1.);
      vAt = standing(); vN = facing; vLay = lay;
      bool red = part > 2.5; vPart = red ? part - 3. : part; vOne = red ? vec3(.46, .012, .016) : yarn(seed.x); vTwo = red ? vec3(.72, .7, .68) : seed.y < .5 ? vOne : yarn(seed.y); vStripes = red ? -1. : step(.7, seed.z);
      gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
    }`,
  fragmentShader: `uniform vec3 flash; varying vec3 vAt, vN, vLay; varying float vPart; flat varying vec3 vOne, vTwo; flat varying vec4 vWarm, vHolo, vBeside; flat varying float vStripes; ${haze} ${thin}
    void main() {
      if (thin(vAt, .75, 1.2)) discard;
      vec3 n = normalize(vN), v = normalize(cameraPosition - vAt); if (!gl_FrontFacing) n = -n; float near = smoothstep(7., 2., distance(cameraPosition, vAt)), round = atan(vLay.x, vLay.z + .02);
      bool fluffy = vStripes < 0. && (vPart < .5 || vPart > 1.5) || vPart > 1.5; vec3 c = vPart < .5 || vPart > 1.5 ? vTwo : vStripes > .5 ? mix(vOne, vTwo, step(.5, fract(vLay.y * 28.))) : vOne;
      // Ribs all the way round, or tufts.
      float knit = fluffy ? .82 + .3 * near * sin(vLay.x * 420. + sin(vLay.y * 310.) * 2.) * sin(vLay.z * 390. + vLay.y * 260.) : 1. - near * (.3 * pow(.5 + .5 * sin(round * 44.), 2.) + .12 * sin(vLay.y * 900.)) * step(0., vStripes);
      vec3 light = vec3(.05, .058, .1) * (1. + .7 * n.y) + vWarm.rgb * (.22 + .95 * max(dot(n, vec3(vWarm.w, vBeside.w, vHolo.w)), 0.)) + vHolo.rgb * (.12 + .9 * max(dot(n, vBeside.xyz), 0.)) + flash * .4;
      light += (vWarm.rgb * .25 + vHolo.rgb * .3 + .03) * pow(1. - abs(dot(n, v)), 3.);
      gl_FragColor = vec4(hazy(c * light * knit * 1.5, vAt), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
