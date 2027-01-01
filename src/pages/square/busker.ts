import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHEST, GUITAR } from './arms';
import { BUSKER, heading } from './ground';
import { haze, nowhere, thin, type Lights } from './light';
import { JOINT } from './wraps';

/** The singer on the edge of the square: a guitar, a microphone, an old rug, a small amplifier, and an open case for whoever likes the song. */
type Paint = [r: number, g: number, b: number];
/** What a surface is made of. */
const PLAIN = 0, SPRUCE = 1, ROSEWOOD = 2, METAL = 3, FELT = 4, PLUSH = 5, GOLD = 6, RUG = 7, FLAME = 8;
const TOP: Paint = [0.62, 0.3, 0.085], SIDE: Paint = [0.17, 0.055, 0.022], BOARD: Paint = [0.035, 0.02, 0.014], IVORY: Paint = [0.62, 0.55, 0.42], BLACK: Paint = [0.014, 0.013, 0.015], STEEL: Paint = [0.42, 0.42, 0.45], VELVET: Paint = [0.13, 0.006, 0.016], COIN: Paint = [0.62, 0.34, 0.06], LEATHER: Paint = [0.09, 0.038, 0.016];
/** How high the rug is, and where things lie on it: to the side, ahead, and how far they are turned. */
export const SPOT = { x: 0, z: 0, high: 0.014 }, CASE = { x: 0.98, z: 0.42, turn: -0.5, size: 0.86 }, AMP = { x: -0.78, z: -0.42, turn: 0.32 };
/** The body he has, and his number, which nobody who walks in can get. */
export const WHO = -7;

type Put = (shape: T.BufferGeometry, paint: Paint, kind?: number) => void;
const workshop = () => {
  const parts: T.BufferGeometry[] = [];
  const put: Put = (shape, paint, kind = PLAIN) => {
    const whole = shape.index ? shape.toNonIndexed() : shape, many = whole.attributes.position.count; whole.deleteAttribute('uv');
    whole.setAttribute('paint', new T.Float32BufferAttribute(Array.from({ length: many }, () => paint).flat(), 3)); whole.setAttribute('part', new T.Float32BufferAttribute(new Array(many).fill(kind), 1)); parts.push(whole);
  };
  return { put, done: () => mergeGeometries(parts) };
};
const box = (x: number, y: number, z: number, w: number, h: number, d: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);

/** Half the outline of a guitar from its tail to its neck: how far along, and how wide. `grow` makes room for a case round it. */
const outline = (grow = 0) => {
  const half = [[-0.345, 0], [-0.342, 0.06], [-0.325, 0.12], [-0.285, 0.17], [-0.225, 0.196], [-0.165, 0.19], [-0.11, 0.162], [-0.06, 0.135], [-0.015, 0.126], [0.03, 0.133], [0.07, 0.143], [0.105, 0.139], [0.132, 0.112], [0.143, 0.06], [0.145, 0]].map(([x, y]) => new T.Vector2(x, y));
  const curve = new T.SplineCurve(half).getPoints(44), points = [...curve, ...curve.slice(1, -1).reverse().map(({ x, y }) => new T.Vector2(x, -y))];
  return points.map(({ x, y }) => { const cx = -0.1, dx = x - cx, long = Math.hypot(dx, y); return new T.Vector2(x + dx / long * grow, y + y / long * grow); });
};

/** Along x to the head, y up across the strings, z out of the front. The sound hole is the middle. */
function guitar(put: Put) {
  const on = (shape: T.BufferGeometry, paint: Paint, kind = PLAIN) => put(shape, paint, kind), shape = new T.Shape(outline());
  const deep = 0.1, body = new T.ExtrudeGeometry(shape, { depth: deep - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2, steps: 1, curveSegments: 1 }).translate(0, 0, -deep + 0.004);
  on(body, SIDE, ROSEWOOD);
  // The top, with a pale line round its edge.
  const edge = new T.Shape(outline(0.0035)), top = new T.Shape(outline(-0.0035)); edge.holes.push(new T.Path(outline(-0.0035))); on(new T.ShapeGeometry(edge).translate(0, 0, 0.0016), IVORY);
  top.holes.push(new T.Path().absarc(0, 0, 0.049, 0, Math.PI * 2, true)); on(new T.ShapeGeometry(top, 40).translate(0, 0, 0.0016), TOP, SPRUCE);
  on(new T.CircleGeometry(0.05, 40).translate(0, 0, 0.0008), [0.004, 0.003, 0.003]); on(new T.RingGeometry(0.052, 0.054, 48).translate(0, 0, 0.0022), BLACK); on(new T.RingGeometry(0.056, 0.061, 48).translate(0, 0, 0.0022), IVORY); on(new T.RingGeometry(0.063, 0.065, 48).translate(0, 0, 0.0022), BLACK);
  // What keeps a pick off the wood.
  const guard = new T.Shape(); guard.moveTo(0.045, -0.048); guard.bezierCurveTo(0.02, -0.075, -0.03, -0.075, -0.052, -0.04); guard.bezierCurveTo(-0.085, -0.05, -0.115, -0.085, -0.1, -0.115); guard.bezierCurveTo(-0.08, -0.135, 0.0, -0.105, 0.045, -0.048); on(new T.ShapeGeometry(guard).translate(0, 0, 0.0024), [0.055, 0.016, 0.008], ROSEWOOD);
  // The bridge, the neck, its frets and the head with its tuners.
  on(box(-0.172, 0, 0.006, 0.032, 0.155, 0.009), BOARD, ROSEWOOD); on(box(-0.168, 0, 0.012, 0.0035, 0.078, 0.006), IVORY); for (let i = 0; i < 6; i++) on(new T.SphereGeometry(0.0035, 8, 6).translate(-0.18, -0.0275 + i * 0.011, 0.0115), IVORY);
  const taper = (x: number) => T.MathUtils.lerp(0.0215, 0.028, (0.477 - x) / 0.43), board = new T.Shape([[0.052, -taper(0.052)], [0.477, -taper(0.477)], [0.477, taper(0.477)], [0.052, taper(0.052)]].map(([x, y]) => new T.Vector2(x, y)));
  on(new T.ExtrudeGeometry(board, { depth: 0.006, bevelEnabled: false }).translate(0, 0, 0.0025), BOARD, ROSEWOOD);
  on(new T.CylinderGeometry(0.0215, 0.0265, 0.345, 20, 1, false, 0, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.82).translate(0.305, 0, 0.0025), SIDE, ROSEWOOD); on(box(0.14, 0, -0.035, 0.03, 0.05, 0.075), SIDE, ROSEWOOD);
  for (let i = 1; i < 20; i++) { const x = 0.477 - 0.645 * (1 - 2 ** (-i / 12)); on(box(x, 0, 0.0088, 0.0018, taper(x) * 2, 0.0016), STEEL, METAL); if ([3, 5, 7, 9, 12, 15].includes(i)) for (const y of i === 12 ? [-0.011, 0.011] : [0]) on(new T.CircleGeometry(0.0033, 12).translate(x + 0.013, y, 0.0087), IVORY); }
  on(box(0.479, 0, 0.008, 0.005, 0.044, 0.007), IVORY);
  const head = new T.Shape([[0, -0.022], [0.03, -0.033], [0.175, -0.036], [0.185, -0.02], [0.18, 0], [0.185, 0.02], [0.175, 0.036], [0.03, 0.033], [0, 0.022]].map(([x, y]) => new T.Vector2(x, y))), tilt = 0.24;
  on(new T.ExtrudeGeometry(head, { depth: 0.014, bevelEnabled: false }).translate(0, 0, -0.01).rotateY(tilt).translate(0.48, 0, 0.002), BLACK, ROSEWOOD);
  for (let i = 0; i < 6; i++) { const side = i < 3 ? 1 : -1, x = 0.045 + i % 3 * 0.05, peg = (shape: T.BufferGeometry) => shape.rotateY(tilt).translate(0.48, 0, 0.002); on(peg(new T.CylinderGeometry(0.0035, 0.0035, 0.016, 10).rotateX(Math.PI / 2).translate(x, side * 0.02, 0.01)), STEEL, METAL); on(peg(new T.CylinderGeometry(0.002, 0.002, 0.02, 8).translate(x, side * 0.043, -0.003)), STEEL, METAL); on(peg(new T.SphereGeometry(0.0085, 10, 8).scale(0.65, 1, 1.15).translate(x, side * 0.056, -0.003)), STEEL, METAL); }
  for (let i = 0; i < 6; i++) { const y0 = -0.0275 + i * 0.011, y1 = -0.0175 + i * 0.007, long = Math.hypot(0.647, y1 - y0); on(box(0, 0, 0, long, 0.0009 + (i > 2 ? 0.0005 : 0), 0.0009).rotateZ(Math.atan2(y1 - y0, 0.647)).translate(0.1545, (y0 + y1) / 2, 0.0135), STEEL, METAL); }
}

/** The strap, from the tail over his left shoulder and round the back to the neck, a little off the shirt. In the place it has before he moves. */
function strap(put: Put) {
  const from = new T.Vector3(-0.34, 0, -0.05).applyMatrix4(GUITAR), to = new T.Vector3(0.13, 0.02, -0.07).applyMatrix4(GUITAR);
  const way = new T.CatmullRomCurve3([from, new T.Vector3(-0.3, 1.09, 0.02), new T.Vector3(-0.17, 1.2, -0.155), new T.Vector3(0.02, 1.38, -0.185), new T.Vector3(0.115, 1.5, -0.12), new T.Vector3(0.135, 1.545, -0.02), new T.Vector3(0.135, 1.47, 0.095), new T.Vector3(0.125, 1.33, 0.165), to]);
  const middle = new T.Vector3(0, 1.3, -0.02), many = 46, at: number[] = [], sides: number[] = [], here = new T.Vector3(), along = new T.Vector3(), out = new T.Vector3(), across = new T.Vector3();
  for (let i = 0; i <= many; i++) { way.getPointAt(i / many, here); way.getTangentAt(i / many, along); out.copy(here).sub(middle).addScaledVector(along, -along.dot(here.clone().sub(middle))).normalize(); across.crossVectors(along, out).multiplyScalar(0.026); for (const side of [-1, 1]) at.push(here.x + across.x * side, here.y + across.y * side, here.z + across.z * side); if (i < many) { const a = i * 2; sides.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const band = new T.BufferGeometry(); band.setAttribute('position', new T.Float32BufferAttribute(at, 3)); band.setIndex(sides); band.computeVertexNormals(); return put(band, LEATHER, FELT);
}

/** The case lies open with its lid leaning back. Coins and what is left of a crowd's kindness lie on the plush. */
function luggage(put: Put, fine: boolean) {
  // Round a guitar with its neck: wide where the body goes, narrow along the neck.
  const half = [[-0.4, 0], [-0.395, 0.09], [-0.36, 0.17], [-0.29, 0.222], [-0.2, 0.232], [-0.12, 0.205], [-0.05, 0.178], [0.02, 0.172], [0.09, 0.182], [0.15, 0.172], [0.2, 0.125], [0.25, 0.085], [0.32, 0.075], [0.5, 0.075], [0.58, 0.082], [0.69, 0.082], [0.72, 0.06], [0.725, 0]].map(([x, y]) => new T.Vector2(x, y));
  const curve = new T.SplineCurve(half).getPoints(fine ? 64 : 34), ring = [...curve, ...curve.slice(1, -1).reverse().map(({ x, y }) => new T.Vector2(x, -y))].map(({ x, y }) => new T.Vector2(x - 0.16, y));
  const inner = ring.map((point, i) => { const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy) || 1; return new T.Vector2(point.x + dy / long * 0.014, point.y - dx / long * 0.014); });
  const skin = inner.map((point, i) => point.clone().lerp(ring[i], -0.2));
  const tray = (deep: number, move: (shape: T.BufferGeometry) => T.BufferGeometry) => {
    const wall = new T.Shape(ring); wall.holes.push(new T.Path(inner)); const flat = { depth: deep, bevelEnabled: false };
    // Lying down: out of the page is up, and the top of the page is away from who looks.
    const laid = (shape: T.BufferGeometry) => move(shape.rotateX(-Math.PI / 2));
    put(laid(new T.ExtrudeGeometry(wall, flat)), BLACK, FELT); put(laid(new T.ExtrudeGeometry(new T.Shape(ring), { depth: 0.012, bevelEnabled: false })), BLACK, FELT); put(laid(new T.ShapeGeometry(new T.Shape(inner)).translate(0, 0, 0.0135)), VELVET, PLUSH);
    const lining: number[] = [], sides: number[] = []; skin.forEach(({ x, y }) => lining.push(x, y, 0.012, x, y, deep - 0.004)); inner.forEach((_, i) => { const a = i * 2, b = (i + 1) % inner.length * 2; sides.push(a, a + 1, b, b, a + 1, b + 1); });
    const band = new T.BufferGeometry(); band.setAttribute('position', new T.Float32BufferAttribute(lining, 3)); band.setIndex(sides); band.computeVertexNormals(); put(laid(band.translate(0, 0, 0.0005)), VELVET, PLUSH);
    const rim = new T.CatmullRomCurve3(ring.filter((_, i) => i % 3 === 0).map(({ x, y }) => new T.Vector3(x, y, deep)), true); put(laid(new T.TubeGeometry(rim, fine ? 120 : 60, 0.004, 6, true)), [0.5, 0.33, 0.12], METAL);
  };
  // The lid turns about the far edge.
  const deep = 0.12, lid = 0.055, back = 0.232; tray(deep, shape => shape); tray(lid, shape => shape.rotateX(Math.PI).translate(0, lid, back).rotateX(-1.9).translate(0, deep, -back));
  for (const x of [-0.35, 0.05, 0.42]) put(box(x, 0.105, Math.abs(x) < 0.1 ? 0.186 : x < 0 ? 0.232 : 0.082, 0.035, 0.03, 0.012), [0.5, 0.33, 0.12], METAL);
  // Tips: more coins where the guitar's body goes, a few further up.
  const roll = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < (fine ? 110 : 60); i++) { const far = Math.sqrt(roll(i)) * (i % 7 ? 0.15 : 0.19), a = roll(i + 50) * 6.283, pile = Math.max(0, 1 - far / 0.15); put(new T.CylinderGeometry(0.019, 0.019, 0.004, 14).rotateX((roll(i + 9) - 0.5) * 0.7 * (0.3 + pile)).rotateZ((roll(i + 19) - 0.5) * 0.7 * (0.3 + pile)).translate(-0.34 + Math.sin(a) * far * 1.15, 0.018 + pile * 0.034 * roll(i + 3), Math.cos(a) * far * 0.85), COIN, GOLD); }
  for (let i = 0; i < 7; i++) put(new T.CylinderGeometry(0.019, 0.019, 0.004, 14).translate(-0.05 + roll(i + 70) * 0.55, 0.017, (roll(i + 80) - 0.5) * 0.1), COIN, GOLD);
}

function microphone(put: Put) {
  const x = -0.56, z = 0.34;
  put(new T.CylinderGeometry(0.13, 0.14, 0.02, 28).translate(x, 0.01, z), BLACK, METAL); put(new T.CylinderGeometry(0.0085, 0.0105, 1.42, 12).translate(x, 0.72, z), STEEL, METAL); put(new T.CylinderGeometry(0.015, 0.015, 0.05, 12).translate(x, 1.0, z), BLACK);
  const boom = new T.Vector3(x, 1.4, z), end = new T.Vector3(-0.03, 1.55, 0.255), way = end.clone().sub(boom), turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), way.clone().normalize()), long = way.length();
  const along = (shape: T.BufferGeometry, up: number) => shape.translate(0, up, 0).applyQuaternion(turn).translate(boom.x, boom.y, boom.z);
  put(along(new T.CylinderGeometry(0.017, 0.012, 0.15, 16), long - 0.1), BLACK, METAL); put(along(new T.SphereGeometry(0.027, 18, 14).scale(1, 1.1, 1), long), [0.2, 0.2, 0.22], METAL); put(along(new T.TorusGeometry(0.0265, 0.003, 8, 22).rotateX(Math.PI / 2), long - 0.002), STEEL, METAL); put(along(new T.CylinderGeometry(0.0055, 0.0055, long + 0.02, 10), long / 2 - 0.09), STEEL, METAL); put(along(new T.CylinderGeometry(0.014, 0.014, 0.05, 12), 0), BLACK);
}

/** A small amplifier in black cloth with a woven front, a storm lantern on it, the rug he stands on, and the lead across it. */
function pitch(put: Put) {
  const set = (shape: T.BufferGeometry) => shape.rotateY(AMP.turn).translate(AMP.x, SPOT.high, AMP.z), w = 0.52, h = 0.46, d = 0.25;
  put(set(box(0, h / 2 + 0.02, 0, w, h, d)), BLACK, FELT); put(set(box(0, 0.19, d / 2 + 0.002, w - 0.07, 0.29, 0.006)), [0.2, 0.13, 0.07], PLUSH); put(set(box(0, 0.405, d / 2 + 0.003, w - 0.07, 0.07, 0.008)), [0.3, 0.2, 0.09], METAL);
  for (const [y, tall] of [[0.342, 0.006], [0.038, 0.006]]) put(set(box(0, y, d / 2 + 0.005, w - 0.06, tall, 0.008)), IVORY); for (const x of [-1, 1]) put(set(box(x * (w / 2 - 0.033), 0.19, d / 2 + 0.005, 0.006, 0.305, 0.008)), IVORY);
  for (let i = 0; i < 6; i++) put(set(new T.CylinderGeometry(0.012, 0.014, 0.02, 14).rotateX(Math.PI / 2).translate(-0.17 + i * 0.058, 0.405, d / 2 + 0.016)), BLACK, METAL); put(set(new T.SphereGeometry(0.009, 12, 8).translate(0.19, 0.405, d / 2 + 0.009)), [2.4, 0.12, 0.05], FLAME);
  put(set(new T.TorusGeometry(0.075, 0.009, 8, 24, Math.PI).scale(1, 0.45, 1).translate(0, h + 0.02, 0)), LEATHER, FELT); for (const x of [-1, 1]) for (const z of [-1, 1]) put(set(new T.CylinderGeometry(0.018, 0.022, 0.022, 12).translate(x * 0.21, 0.01, z * 0.085)), BLACK);
  // The lantern: a tin foot and cap, four wires, and a flame.
  const lit = (shape: T.BufferGeometry) => set(shape.translate(0.17, h + 0.02, -0.02)); put(lit(new T.CylinderGeometry(0.045, 0.052, 0.035, 20).translate(0, 0.018, 0)), [0.2, 0.05, 0.03], METAL); put(lit(new T.CylinderGeometry(0.018, 0.05, 0.045, 20).translate(0, 0.182, 0)), [0.2, 0.05, 0.03], METAL); put(lit(new T.TorusGeometry(0.05, 0.003, 6, 24).translate(0, 0.21, 0)), STEEL, METAL);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; put(lit(new T.CylinderGeometry(0.0025, 0.0025, 0.13, 6).translate(Math.sin(a) * 0.045, 0.098, Math.cos(a) * 0.045)), STEEL, METAL); } put(lit(new T.SphereGeometry(0.021, 14, 12).scale(1, 1.9, 1).translate(0, 0.088, 0)), [4.2, 2.1, 0.7], FLAME);
  put(new T.BoxGeometry(2.7, SPOT.high, 1.9).translate(0.12, SPOT.high / 2, 0.1), [0.11, 0.014, 0.018], RUG);
  put(new T.TubeGeometry(new T.CatmullRomCurve3([[-0.62, 0.05, -0.28], [-0.45, 0.022, -0.05], [-0.72, 0.022, 0.2], [-0.62, 0.022, 0.42], [-0.56, 0.03, 0.36]].map(([x, y, z]) => new T.Vector3(x, y, z))), 40, 0.006, 6), BLACK, FELT);
}

/** From his own place to the square's. */
const turn = heading(BUSKER), out = (x: number, z: number): [number, number] => [BUSKER.x + Math.cos(turn) * x + Math.sin(turn) * z, BUSKER.z - Math.sin(turn) * x + Math.cos(turn) * z];
const LANTERN = [out(AMP.x + 0.15, AMP.z)[0], 0.62, out(AMP.x + 0.15, AMP.z)[1]].map(value => value.toFixed(3)).join();

const look = `uniform vec3 flash, warm, from; varying vec3 vAt, vN, vLay, vPaint; flat varying float vKind; ${haze} ${thin}
  float grain(vec2 p) { return sin(p.y * 900. + sin(p.x * 9.) * 3.) * .5 + sin(p.y * 2300. + p.x * 14.) * .3; }
  void main() {
    if (thin(vAt, .75, 1.2)) discard;
    vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), c = vPaint; if (dot(n, v) < 0.) n = -n; float near = smoothstep(6., 1.5, distance(cameraPosition, vAt)), gloss = .12, tight = 24.;
    if (vKind > .5 && vKind < 1.5) { c *= 1. + .1 * near * grain(vLay.xy); c *= mix(1., .5, smoothstep(.13, .2, length(vLay.xy * vec2(.75, 1.) + vec2(.08, 0.)))); gloss = .5; tight = 60.; }
    else if (vKind > 1.5 && vKind < 2.5) { c *= 1. + .16 * near * grain(vLay.xy + vLay.z); gloss = .4; tight = 60.; }
    else if (vKind > 2.5 && vKind < 3.5) { gloss = 1.; tight = 50.; }
    else if (vKind > 4.5 && vKind < 5.5) c *= (.7 + 1.6 * pow(1. - max(dot(n, v), 0.), 2.)) * (.9 + .1 * near * sin(vLay.x * 700. + sin(vLay.z * 500.)));
    else if (vKind > 5.5 && vKind < 6.5) { gloss = 1.6; tight = 30.; }
    else if (vKind > 6.5 && vKind < 7.5) {
      // A border, a field of diamonds and a worn middle.
      vec2 q = vLay.xz - vec2(.12, .1), side = vec2(1.35, .95) - abs(q); float edge = min(side.x, side.y), knots = .88 + .12 * sin(q.x * 420.) * sin(q.y * 420.) * near; vec2 cell = fract(q * vec2(3.2, 3.1)) - .5; float diamond = abs(cell.x) + abs(cell.y);
      vec3 cream = vec3(.34, .24, .13), blue = vec3(.018, .03, .07); c = mix(c, blue, step(.2, diamond) * step(diamond, .3)); c = mix(c, cream, step(diamond, .08)); c = edge < .03 ? cream : edge < .16 ? mix(blue, cream, step(.62, sin(q.x * 26.) * sin(q.y * 26.) + .5)) : edge < .18 ? cream : c;
      c *= knots * (1. + .25 * smoothstep(.7, .1, length(q))); gloss = .04;
    }
    else if (vKind > 7.5) { gl_FragColor = vec4(hazy(c, vAt), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return; }
    // The lantern on his amplifier, the lamps of the square, and the evening sky.
    vec3 to = vec3(${LANTERN}) - vAt, lamp = normalize(to); float glow = 1.6 / (.6 + dot(to, to) * 2.);
    vec3 light = vec3(.15, .17, .3) * (.7 + .5 * n.y) + warm * (.3 + 1.1 * max(dot(n, from), 0.)) + vec3(1., .56, .25) * (.12 + glow * max(dot(n, lamp), 0.)) + flash * .5;
    vec3 shine = warm * pow(max(dot(n, normalize(v + from)), 0.), tight) + vec3(1., .6, .3) * min(glow, 1.) * pow(max(dot(n, normalize(v + lamp)), 0.), tight) + vec3(.12, .11, .17) * pow(1. - max(dot(n, v), 0.), 4.);
    gl_FragColor = vec4(hazy(c * light * 1.35 + shine * gloss * (vKind > 5.5 && vKind < 6.5 ? c : vec3(.6)), vAt), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function busker(shared: Record<string, T.IUniform>, light: Lights, fine: boolean) {
  const [x, z] = out(SPOT.x, SPOT.z), { warm, from } = light.at(x, z, nowhere()), row = { value: 0 }, uniforms = { ...shared, flash: light.flash, warm: { value: warm }, from: { value: from.clone().normalize() } };
  // What he carries goes where his chest goes.
  const worn = workshop(); guitar(worn.put); const carried = workshop(); strap(carried.put);
  const own = worn.done(), lay = own.attributes.position.clone(); own.applyMatrix4(GUITAR); own.setAttribute('lay', lay); const rest = carried.done(); rest.setAttribute('lay', rest.attributes.position.clone());
  const kit = mergeGeometries([own, rest]);
  const things = new T.Mesh(kit, new T.ShaderMaterial({
    uniforms: { ...uniforms, row }, side: T.DoubleSide,
    vertexShader: `${JOINT.replace('attribute vec2 hold;', 'uniform float row; vec2 hold;')} attribute vec3 paint, lay; attribute float part; varying vec3 vAt, vN, vLay, vPaint; flat varying float vKind;
      void main() {
        hold = vec2(row, 1.); const int bone = ${CHEST}; vec3 p = pose(cell(1)); vec4 stand = cell(0), q = swing(p, bone); float c = cos(stand.z), s = sin(stand.z); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
        vAt = turn * (spin(q, position) + shift(p, bone)) * stand.w + vec3(stand.x, fract(cell(10).y) * 16., stand.y); vN = turn * spin(q, normal); vLay = lay; vPaint = paint; vKind = part; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
      }`,
    fragmentShader: look,
  }));
  const laid = workshop(), mic = workshop(), ground_ = workshop(); luggage(laid.put, fine); microphone(mic.put); pitch(ground_.put);
  const [cx, cz] = [CASE.x, CASE.z], still = mergeGeometries([laid.done().scale(CASE.size, CASE.size, CASE.size).rotateY(CASE.turn).translate(cx, SPOT.high, cz), mic.done().translate(SPOT.x, SPOT.high, SPOT.z), ground_.done()]); still.setAttribute('lay', still.attributes.position.clone()); still.rotateY(turn).translate(BUSKER.x, 0, BUSKER.z);
  const floor = new T.Mesh(still, new T.ShaderMaterial({
    uniforms, side: T.DoubleSide,
    vertexShader: 'attribute vec3 paint, lay; attribute float part; varying vec3 vAt, vN, vLay, vPaint; flat varying float vKind; void main() { vAt = position; vN = normal; vLay = lay; vPaint = paint; vKind = part; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: look,
  }));
  const group = new T.Group(); for (const mesh of [things, floor]) { mesh.frustumCulled = false; group.add(mesh); }
  return { group, row, place: [x, z, turn] as [number, number, number], case: out(CASE.x, CASE.z) };
}
