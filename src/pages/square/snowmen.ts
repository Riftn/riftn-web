import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hill, spokes } from './ground';
import { haze, nowhere, type Lights } from './light';
import { WHITE } from './season';

type Paint = [r: number, g: number, b: number, kind: number];
/** Snow, cloth that is knitted, and everything else: the last number of a paint says which. */
const SNOW: Paint = [1, 1, 1, 1], COAL: Paint = [0.012, 0.012, 0.016, 0], WOOD: Paint = [0.05, 0.03, 0.018, 0], CARROT: Paint = [0.72, 0.17, 0.02, 0];
const cloth = (r: number, g: number, b: number): Paint => [r, g, b, 2];
/** What each of them wears: a hat of felt, one that is knitted, or a bucket. */
const LOOKS = [{ hat: 'felt', wool: cloth(0.5, 0.02, 0.03) }, { hat: 'knit', wool: cloth(0.03, 0.2, 0.09) }, { hat: 'bucket', wool: cloth(0.55, 0.3, 0.03) }, { hat: 'knit', wool: cloth(0.5, 0.02, 0.03) }, { hat: 'felt', wool: cloth(0.04, 0.09, 0.3) }];
/** The three balls: how high the middle of each is, and how big. */
const BALLS = [[0.4, 0.5], [1.06, 0.37], [1.56, 0.255]];

/** One of them at the middle of nowhere, looking along z. Balls rolled by hand are never quite round. */
function build(which: number, fine: boolean) {
  const { hat, wool } = LOOKS[which % LOOKS.length], parts: T.BufferGeometry[] = []; let seed = 31 + which * 97; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const put = (shape: T.BufferGeometry, paint: Paint) => { const many = shape.attributes.position.count; if (!shape.index) shape.setIndex(Array.from({ length: many }, (_, i) => i)); shape.deleteAttribute('uv'); shape.setAttribute('paint', new T.Float32BufferAttribute(Array.from({ length: many }, () => paint).flat(), 4)); parts.push(shape); };
  const lump = (y: number, r: number, squash = 1) => {
    const ball = new T.SphereGeometry(1, fine ? 34 : 20, fine ? 22 : 13), at = ball.attributes.position, normal = ball.attributes.normal, p = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), shift = roll() * 9;
    const out = (v: T.Vector3) => v.multiplyScalar(r * (1 + 0.035 * Math.sin(v.x * 3.1 + shift) * Math.sin(v.y * 3.7 + v.z * 2.3 + shift) + 0.012 * Math.sin(v.x * 9 + v.y * 7 + shift) * Math.sin(v.z * 11 - v.y * 5)));
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).normalize(); side.set(p.z, 0, -p.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); up.crossVectors(p, side);
      a.copy(p).addScaledVector(side, 0.02); b.copy(p).addScaledVector(up, 0.02); out(a.normalize()); out(b.normalize()); out(p); a.sub(p); b.sub(p); a.cross(b).normalize(); a.y /= squash; a.normalize(); normal.setXYZ(i, a.x, a.y, a.z); at.setXYZ(i, p.x, p.y * squash + y, p.z);
    }
    put(ball, SNOW);
  };
  for (const [y, r] of BALLS) lump(y, r); lump(-0.15, 1.15, 0.2);
  // Face and front: a carrot, coal for eyes, mouth and buttons.
  const [head, wide] = BALLS[2], front = (x: number, y: number, middle: number, r: number) => Math.sqrt(Math.max(0, r * r - x * x - (y - middle) ** 2));
  put(new T.ConeGeometry(0.036, 0.27, 9).rotateX(Math.PI / 2 + 0.06).translate(0.004, head + 0.005, wide + 0.1), CARROT);
  const coal = (x: number, y: number, middle: number, r: number, size: number) => put(new T.SphereGeometry(size, 7, 5).scale(1, 1.1, 0.8).rotateZ(roll() * 3).translate(x, y, front(x, y, middle, r) - size * 0.15), COAL);
  for (const side of [-1, 1]) coal(side * 0.088, head + 0.075, head, wide, 0.027);
  for (let i = -2; i <= 2; i++) coal(i * 0.048, head - 0.115 + i * i * 0.012, head, wide, 0.015);
  for (const y of [0.92, 1.06, 1.2]) coal((roll() - 0.5) * 0.02, y, BALLS[1][0], BALLS[1][1], 0.027);
  // Arms: a stick each, with a few twigs for fingers.
  for (const side of [-1, 1]) {
    const lift = 0.35 + roll() * 0.75, arm = new T.Matrix4().makeRotationFromEuler(new T.Euler(0.2 + roll() * 0.3, 0, side * (lift - Math.PI / 2))).setPosition(side * 0.3, 1.14, 0.04);
    const stick = (long: number, thick: number, from: number, turn: number) => put(new T.CylinderGeometry(thick * 0.55, thick, long, 6).translate(0, long / 2, 0).rotateZ(turn).translate(0, from, 0).applyMatrix4(arm), WOOD);
    stick(0.62, 0.017, 0, 0); stick(0.17, 0.009, 0.58, 0.5); stick(0.19, 0.009, 0.56, -0.45); stick(0.13, 0.008, 0.36, side * 0.8);
  }
  // A scarf round the neck, both ends hanging in front.
  put(new T.TorusGeometry(0.215, 0.062, 9, 26).rotateX(Math.PI / 2).scale(1, 0.95, 1).rotateZ(0.06).translate(0, 1.365, 0.01), wool);
  for (const [x, long, lean] of [[0.08, 0.42, 0.1], [0.15, 0.31, 0.22]]) { const end = new T.BoxGeometry(0.115, long, 0.035, 3, 8, 1).translate(0, -long / 2, 0), at = end.attributes.position; for (let i = 0; i < at.count; i++) { const down = -at.getY(i); at.setZ(i, at.getZ(i) + Math.sin(Math.min(1, down / 0.34) * 1.7) * 0.15 + 0.008 * Math.sin(down * 30)); } end.rotateZ(lean).translate(x, 1.36, 0.23); end.computeVertexNormals(); put(end, wool); }
  const top = new T.Matrix4().makeRotationFromEuler(new T.Euler(-0.1, 0, (roll() - 0.5) * 0.3)).setPosition(0, head + wide * 0.72, -0.02), wear = (shape: T.BufferGeometry, y: number, paint: Paint) => put(shape.translate(0, y, 0).applyMatrix4(top), paint);
  if (hat === 'felt') { const felt: Paint = [0.018, 0.018, 0.024, 0]; wear(new T.CylinderGeometry(0.31, 0.31, 0.022, 28), 0, felt); wear(new T.CylinderGeometry(0.2, 0.18, 0.3, 28), 0.15, felt); wear(new T.CylinderGeometry(0.186, 0.184, 0.06, 28, 1, true), 0.045, wool); wear(new T.CylinderGeometry(0.17, 0.2, 0.025, 24), 0.31, SNOW); }
  else if (hat === 'knit') { wear(new T.SphereGeometry(0.235, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.05, 1), -0.02, wool); wear(new T.TorusGeometry(0.225, 0.034, 8, 28).rotateX(Math.PI / 2), 0, cloth(0.62, 0.6, 0.56)); wear(new T.SphereGeometry(0.075, 16, 10), 0.27, cloth(0.62, 0.6, 0.56)); }
  else { const tin: Paint = [0.1, 0.13, 0.17, 3]; wear(new T.CylinderGeometry(0.17, 0.24, 0.34, 26), 0.14, tin); wear(new T.TorusGeometry(0.24, 0.012, 6, 28).rotateX(Math.PI / 2), -0.03, tin); wear(new T.CylinderGeometry(0.14, 0.165, 0.03, 24), 0.32, SNOW); }
  return mergeGeometries(parts);
}

/** A few snowmen on the lawn in front of the flower beds, one with a little one next to it. One mesh, and nothing of it is a file. */
export function snowmen(light: Lights, taken: number[][], fine: boolean) {
  const all: T.BufferGeometry[] = [], add = (x: number, z: number, turn: number, size: number, which: number) => {
    const { warm, from } = light.at(x, z, nowhere()), one = build(which, fine).scale(size, size, size).rotateY(turn).translate(x, hill(x, z), z), many = one.attributes.position.count;
    // How much of the sky a place sees: little where two balls meet and close to the ground.
    const at = one.attributes.position, open = new Float32Array(many), y0 = hill(x, z); for (let i = 0; i < many; i++) { const up = (at.getY(i) - y0) / size, near = Math.min(...[0.74, 1.35].map(y => Math.abs(up - y))), away = Math.hypot(at.getX(i) - x, at.getZ(i) - z) / size; open[i] = Math.min(1, 0.42 + near * 3.4 + Math.max(0, away - 0.24) * 1.4) * (0.62 + 0.38 * Math.min(1, up / 0.4 + Math.max(0, away - 0.5) * 2)); }
    one.setAttribute('open', new T.BufferAttribute(open, 1)); one.setAttribute('warm', new T.Float32BufferAttribute(Array.from({ length: many }, () => [warm.r, warm.g, warm.b]).flat(), 3)); one.setAttribute('from', new T.Float32BufferAttribute(Array.from({ length: many }, () => from.toArray()).flat(), 3)); all.push(one);
  };
  const free = (x: number, z: number) => taken.every(([tx, tz, room = 1.3]) => Math.hypot(tx - x, tz - z) > room); const beside = spokes(1.075); let which = 0;
  for (let i = 1; i < beside.length && which < 6; i += 2) {
    const [bx, bz, turn] = beside[i], spots = [2.95, -2.95].map(side => [bx + Math.cos(turn) * side - Math.sin(turn) * 0.15, bz - Math.sin(turn) * side - Math.cos(turn) * 0.15, side]).filter(([x, z]) => free(x, z)); if (!spots.length) continue;
    const [x, z, side] = spots[which % spots.length]; add(x, z, turn - Math.sign(side) * 0.25, 1, which);
    if (which % 3 === 1) { const sx = x + Math.cos(turn) * Math.sign(side) * 0.95, sz = z - Math.sin(turn) * Math.sign(side) * 0.95; if (free(sx, sz)) add(sx, sz, turn - Math.sign(side) * 0.1, 0.62, which + 2); }
    which++;
  }
  const mesh = new T.Mesh(mergeGeometries(all), new T.ShaderMaterial({
    uniforms: { flash: light.flash },
    vertexShader: 'attribute vec4 paint; attribute vec3 warm, from; attribute float open; varying vec3 vAt, vN, vWarm, vFrom; varying vec4 vPaint; varying float vOpen; void main() { vAt = position; vN = normal; vPaint = paint; vWarm = warm; vFrom = from; vOpen = open; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 flash; varying vec3 vAt, vN, vWarm, vFrom; varying vec4 vPaint; varying float vOpen; ${haze}
      float speck(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), l = normalize(vFrom); bool snow = vPaint.a > .5 && vPaint.a < 1.5; float knit = step(1.5, vPaint.a) * step(vPaint.a, 2.5);
        // Snow lets light through, so its shade is soft and blue. Wool has rows of stitches.
        float straight = dot(n, l), lit = snow ? pow(clamp(straight * .6 + .4, 0., 1.), 1.4) : max(straight * .8 + .2, 0.), rows = 1. - knit * .4 * (.5 + .5 * sin(vAt.y * 260. + 2. * abs(sin((vAt.x + vAt.z) * 90.)))) * smoothstep(14., 5., distance(cameraPosition, vAt));
        vec3 base = snow ? ${WHITE} * (.93 + .07 * speck(floor(vAt * 140.))) : vPaint.rgb * rows, r = reflect(-v, n); float rim = pow(1. - max(dot(n, v), 0.), 3.);
        vec3 lamp = vWarm * 1.5 * lit + vec3(.17, .19, .34) * (.55 + .45 * n.y) + vec3(.2, .09, .1) * max(-n.z * .5 + .3, 0.) + flash * .6;
        gl_FragColor = vec4(hazy(base * lamp * vOpen * 1.25 + (snow ? vec3(.05, .06, .11) * rim : (vPaint.a > 2.5 ? 1. : .16) * (vWarm * pow(max(dot(r, l), 0.), 24.) + vec3(.2, .13, .2) * rim)), vAt), 1.);
      }`,
  })); mesh.frustumCulled = false; return mesh;
}
