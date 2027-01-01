import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HAND, held } from './arms';
import { ACTS, heading, type Act } from './ground';
import { haze, nowhere, thin, type Lights } from './light';
import { winter } from './season';
import { JOINT } from './wraps';

type Paint = [r: number, g: number, b: number];
type Three = [x: number, y: number, z: number];
/** What a part is made of: painted, a lamp, something that shines, the sign, velvet, or the lining of the cape. */
const PLAIN = 0, LAMP = 1, SHINE = 2, SIGN = 3, VELVET = 4, LINED = 5;
const GOLD: Paint = [0.62, 0.36, 0.08], NIGHT: Paint = [0.035, 0.02, 0.1], BLACK: Paint = [0.012, 0.012, 0.017], RED: Paint = [0.42, 0.012, 0.03], WARM: Paint = [3.4, 1.9, 0.75], STONE: Paint = [0.5, 0.47, 0.45], SNOW: Paint = [0.62, 0.68, 0.79], WHITE: Paint = [0.7, 0.68, 0.64], BRONZE: Paint = [0.36, 0.2, 0.075];
/** How high each of them stands: on a stage, on a plinth, on the stones. */
export const HIGH: Record<Act, number> = { magician: 0.16, statue: 0.45, mime: 0 };
/** Where the hat for tips lies, before the performer who owns it, and the hat on the magician's table. */
export const JAR: Record<Act, Three> = { magician: [-1, 0.24, 1.35], statue: [0.52, 0.12, 0.86], mime: [0.85, 0.08, 0.7] }, TABLE: Three = [0.4, 1.02, 0.72];

/** Collects shapes with their paint into one. */
function box() {
  const parts: T.BufferGeometry[] = [];
  const put = (shape: T.BufferGeometry, paint: Paint, kind = PLAIN) => {
    const many = shape.attributes.position.count; if (!shape.index) shape.setIndex(Array.from({ length: many }, (_, i) => i));
    shape.setAttribute('paint', new T.Float32BufferAttribute(Array.from({ length: many }, () => [...paint, kind]).flat(), 4)); parts.push(shape); return shape;
  };
  return { put, parts };
}
type Put = ReturnType<typeof box>['put'];
const block = (x: number, y: number, z: number, w: number, h: number, d: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);
/** Cloth in folds, `wide` by `high`, hanging down from (0, 0). */
const folds = (wide: number, high: number, many: number, deep: number, fine: boolean) => {
  const shape = new T.PlaneGeometry(wide, high, many * (fine ? 8 : 5), 6).translate(0, -high / 2, 0), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) { const x = at.getX(i) / wide + 0.5, down = -at.getY(i) / high; at.setZ(i, Math.sin(x * many * Math.PI * 2 + 0.7 * Math.sin(x * 9)) * deep * (0.55 + 0.45 * down)); }
  shape.computeVertexNormals(); return shape;
};
/** A top hat, open end up or on a head. */
const topper = (put: Put, move: T.Matrix4, felt: Paint, band: Paint, round: number) => {
  put(new T.CylinderGeometry(0.112, 0.1, 0.19, round, 1, true).translate(0, 0.095, 0).applyMatrix4(move), felt, SHINE); put(new T.CircleGeometry(0.112, round).rotateX(-Math.PI / 2).translate(0, 0.19, 0).applyMatrix4(move), felt, SHINE);
  put(new T.CylinderGeometry(0.1035, 0.1015, 0.035, round, 1, true).translate(0, 0.022, 0).applyMatrix4(move), band);
  const rim = new T.RingGeometry(0.098, 0.172, round, 2).rotateX(-Math.PI / 2), at = rim.attributes.position; for (let i = 0; i < at.count; i++) at.setY(i, 0.02 * (Math.abs(at.getX(i)) / 0.17) ** 2.4); rim.computeVertexNormals(); put(rim.applyMatrix4(move), felt, SHINE);
};
const upside = (x: number, y: number, z: number, lean = 0) => new T.Matrix4().makeRotationFromEuler(new T.Euler(Math.PI + lean, 0, lean * 0.6)).setPosition(x, y, z);
/** What people have given already. */
const coins = (put: Put, [x, y, z]: Three, r: number, many: number) => { for (let i = 0; i < many; i++) { const a = i * 2.4, far = Math.sqrt((i + 0.5) / many) * r; put(new T.CylinderGeometry(0.024, 0.024, 0.006, 14).rotateX(0.5 * Math.sin(i * 5)).rotateZ(0.5 * Math.cos(i * 7)).translate(x + Math.sin(a) * far, y + (i % 3) * 0.007, z + Math.cos(a) * far), GOLD, SHINE); } };

/** What stands still, each act looking along z from the middle of nowhere. */
function build(fine: boolean): Record<Act, T.BufferGeometry> {
  const round = fine ? 28 : 16, made = {} as Record<Act, T.BufferGeometry>;
  const act = (name: Act, make: (put: Put) => void) => { const { put, parts } = box(); make(put); made[name] = mergeGeometries(parts); parts.forEach(part => part.dispose()); };
  act('magician', put => {
    const floor = HIGH.magician, jar = JAR.magician;
    put(new T.CylinderGeometry(1.95, 2.02, floor, round * 2).translate(0, floor / 2, 0), NIGHT); put(new T.TorusGeometry(1.97, 0.022, 6, round * 2).rotateX(Math.PI / 2).translate(0, floor - 0.02, 0), GOLD, SHINE);
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; put(new T.SphereGeometry(0.026, 8, 6).translate(Math.sin(a) * 2.0, floor - 0.075, Math.cos(a) * 2.0), WARM, LAMP); }
    // The curtain between two posts, tied back drapes before it, and the sign over the top.
    for (const side of [-1, 1]) {
      put(new T.CylinderGeometry(0.045, 0.055, 2.75, 12).translate(side * 1.34, floor + 1.37, -0.95), GOLD, SHINE); put(new T.SphereGeometry(0.085, 14, 10).translate(side * 1.34, floor + 2.8, -0.95), GOLD, SHINE);
      const drape = folds(0.62, 2.12, 4, 0.045, fine), at = drape.attributes.position;
      for (let i = 0; i < at.count; i++) { const down = -at.getY(i) / 2.12, pinch = 1 - 0.68 * Math.exp(-(((down - 0.58) / 0.2) ** 2)); at.setX(i, side * (1.27 - (0.31 - side * at.getX(i)) * pinch)); at.setZ(i, at.getZ(i) - 0.8); at.setY(i, at.getY(i) + floor + 2.2); }
      drape.computeVertexNormals(); put(drape, GOLD, VELVET); put(new T.TorusGeometry(0.1, 0.014, 6, 16).rotateX(Math.PI / 2).translate(side * 1.17, floor + 0.98, -0.8), GOLD, SHINE);
    }
    put(folds(2.6, 2.2, 15, 0.038, fine).translate(0, floor + 2.24, -0.98), RED, VELVET);
    put(block(0, floor + 2.52, -0.95, 2.9, 0.66, 0.09), NIGHT); put(new T.PlaneGeometry(2.74, 0.52).translate(0, floor + 2.52, -0.9), [1, 1, 1], SIGN);
    for (let i = 0; i < 34; i++) { const along = i / 34 * 7.0, [x, y] = along < 2.86 ? [-1.43 + along, 0.31] : along < 3.5 ? [1.43, 0.31 - (along - 2.86)] : along < 6.36 ? [1.43 - (along - 3.5), -0.31] : [-1.43, -0.31 + (along - 6.36)]; put(new T.SphereGeometry(0.03, 8, 6).translate(x, floor + 2.52 + y, -0.885), WARM, LAMP); }
    if (winter) put(new T.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.42, 0.075, 0.075).translate(0, floor + 2.84, -0.95), SNOW);
    // The table under a cloth with a gold hem.
    const [tx, ty, tz] = TABLE, top = floor + ty - 0.19, cloth = new T.CylinderGeometry(0.25, 0.36, 0.8, 48, 5, true), at = cloth.attributes.position;
    for (let i = 0; i < at.count; i++) { const down = 0.5 - at.getY(i) / 0.8, a = Math.atan2(at.getX(i), at.getZ(i)), r = 1 + 0.13 * down * Math.sin(a * 9); at.setX(i, at.getX(i) * r); at.setZ(i, at.getZ(i) * r); }
    cloth.computeVertexNormals(); put(cloth.translate(tx, top - 0.4, tz), NIGHT, VELVET); put(new T.CylinderGeometry(0.255, 0.255, 0.016, round).translate(tx, top, tz), NIGHT); put(new T.TorusGeometry(0.254, 0.009, 6, round).rotateX(Math.PI / 2).translate(tx, top, tz), GOLD, SHINE);
    topper(put, upside(tx, floor + ty, tz), BLACK, RED, round); topper(put, upside(jar[0], floor + 0.195, jar[2], 0.1), BLACK, GOLD, round); coins(put, [jar[0], floor + 0.165, jar[2]], 0.078, 20);
  });
  act('statue', put => {
    const high = HIGH.statue, [x, , z] = JAR.statue;
    put(block(0, 0.05, 0, 1.12, 0.1, 1.12), STONE); put(block(0, high / 2 + 0.03, 0, 0.9, high - 0.12, 0.9), STONE); put(block(0, high - 0.04, 0, 1, 0.08, 1), STONE); put(block(0, 0.24, 0.452, 0.5, 0.15, 0.012), BRONZE, SHINE);
    if (winter) for (const [sx, sz, long, turn] of [[0, 0.525, 1, 0], [0, -0.525, 1, 0], [0.525, 0, 1, 1], [-0.525, 0, 1, 1]]) put(new T.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(long * 0.52, 0.035, 0.05).rotateY(turn * Math.PI / 2).translate(sx, 0.1, sz), SNOW);
    topper(put, upside(x, 0.195, z, 0.08), BRONZE, BLACK, round); coins(put, [x, 0.165, z], 0.078, 18);
  });
  act('mime', put => {
    const [x, , z] = JAR.mime;
    // Her striped case lies open, lined in red, with what people threw in.
    const turn = new T.Matrix4().makeRotationY(-0.22).setPosition(x, 0, z), lid = new T.Matrix4().makeRotationX(-0.3).setPosition(0, 0.12, -0.21), wide = 0.66, deep = 0.42;
    const part = (shape: T.BufferGeometry, paint: Paint, kind = PLAIN, up = false) => put((up ? shape.applyMatrix4(lid) : shape).applyMatrix4(turn), paint, kind);
    for (let i = 0; i < 8; i++) { const at = (i - 3.5) * wide / 8, paint = i % 2 ? BLACK : WHITE; for (const side of [-1, 1]) part(block(at, 0.06, side * deep / 2, wide / 8, 0.12, 0.018), paint); part(block(at, deep / 2, -0.05, wide / 8, deep, 0.018), paint, PLAIN, true); for (const y of [0.009, deep - 0.009]) part(block(at, y, -0.01, wide / 8, 0.018, 0.08), paint, PLAIN, true); }
    for (const side of [-1, 1]) { part(block(side * wide / 2, 0.06, 0, 0.018, 0.12, deep + 0.018), BLACK); part(block(side * wide / 2, deep / 2, -0.01, 0.018, deep, 0.08), BLACK, PLAIN, true); part(block(side * 0.2, 0.075, deep / 2 + 0.012, 0.045, 0.05, 0.012), GOLD, SHINE); }
    part(block(0, 0.022, 0, wide - 0.02, 0.02, deep - 0.02), RED, VELVET); part(block(0, deep / 2, -0.036, wide - 0.02, deep - 0.02, 0.012), RED, VELVET, true); part(new T.TorusGeometry(0.055, 0.011, 6, 14, Math.PI).rotateX(Math.PI / 2).translate(0, 0.07, deep / 2 + 0.012), RED);
    for (const [cx, cz, r, many] of [[-0.12, 0.03, 0.12, 22], [0.13, -0.03, 0.11, 18], [0.02, 0.1, 0.08, 9]]) { const spot = new T.Vector3(cx, 0.03, cz).applyMatrix4(turn); coins(put, [spot.x, spot.y, spot.z], r, many); }
  });
  return made;
}

/** The sign over the curtain. */
function sign() {
  const art = document.createElement('canvas'), pen = art.getContext('2d'); art.width = 1024; art.height = 194; const map = new T.CanvasTexture(art); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const paint = () => {
    if (!pen) return;
    pen.fillStyle = '#1a0f3d'; pen.fillRect(0, 0, 1024, 194); pen.textBaseline = 'middle'; pen.textAlign = 'center'; pen.fillStyle = '#ffd98a'; pen.shadowColor = '#ff9d2e'; pen.shadowBlur = 16;
    pen.font = '800 104px Manrope, system-ui'; pen.letterSpacing = '26px'; pen.fillText('MAGIC', 525, 74); pen.letterSpacing = '4px'; pen.font = '600 40px Manrope, system-ui'; pen.shadowBlur = 6; pen.fillStyle = '#fff1d2'; pen.fillText('The Great Riftini', 514, 157);
    for (const x of [130, 894]) for (const [dx, dy, r] of [[0, 74, 34], [-62, 128, 15], [58, 32, 13]]) { pen.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, far = i % 2 ? r * 0.34 : r; pen.lineTo(x + dx + Math.sin(a) * far, dy - Math.cos(a) * far); } pen.fillStyle = '#ffd98a'; pen.fill(); }
    map.needsUpdate = true;
  };
  paint(); void document.fonts?.load('800 104px Manrope').then(paint).catch(() => undefined); return map;
}

/** The stands of the street performers and the hats for tips. One mesh for all of it. */
export function kit(light: Lights, time: { value: number }, fine: boolean) {
  const parts = build(fine), all = (Object.keys(ACTS) as Act[]).map(name => {
    const part = parts[name], at = ACTS[name], { warm, from } = light.at(at.x, at.z, nowhere()), many = part.attributes.position.count; part.rotateY(heading(at)).translate(at.x, 0, at.z);
    part.setAttribute('warm', new T.Float32BufferAttribute(Array.from({ length: many }, () => [warm.r, warm.g, warm.b]).flat(), 3)); part.setAttribute('from', new T.Float32BufferAttribute(Array.from({ length: many }, () => from.toArray()).flat(), 3)); return part;
  });
  const mesh = new T.Mesh(mergeGeometries(all), new T.ShaderMaterial({
    uniforms: { flash: light.flash, time, map: { value: sign() } }, side: T.DoubleSide,
    vertexShader: 'attribute vec4 paint; attribute vec3 warm, from; varying vec3 vAt, vN, vWarm, vFrom; varying vec4 vPaint; varying vec2 vUv; void main() { vAt = position; vN = normal; vPaint = paint; vWarm = warm; vFrom = from; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 flash; uniform float time; uniform sampler2D map; varying vec3 vAt, vN, vWarm, vFrom; varying vec4 vPaint; varying vec2 vUv; ${haze} ${thin}
      void main() {
        if (thin(vAt, .7, 1.8)) discard;
        float kind = vPaint.a; if (kind > .5 && kind < 1.5) { gl_FragColor = vec4(hazy(vPaint.rgb * (.72 + .4 * sin(time * 5. - (vAt.x + vAt.z) * 5.)), vAt), 1.); return; }
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), l = normalize(vFrom), base = vPaint.rgb; if (dot(n, v) < 0.) n = -n;
        if (kind > 2.5 && kind < 3.5) { vec3 lit = texture2D(map, vUv).rgb; gl_FragColor = vec4(hazy(lit * lit * 1.5 + lit * .12, vAt), 1.); return; }
        float rim = pow(1. - max(dot(n, v), 0.), 3.), lit = max(dot(n, l) * .62 + .38, 0.), close = smoothstep(0., .5, vAt.y);
        vec3 lamp = vWarm * 1.6 * lit + vec3(.2, .22, .38) * (.6 + .4 * n.y) + flash * .7, r = reflect(-v, n);
        vec3 c = base * lamp * (.6 + .4 * close);
        if (kind > 3.5) c += base * vWarm * rim * 1.6; else c += (kind > 1.5 ? base * 3. + .03 : vec3(.05)) * (vWarm * pow(max(dot(r, l), 0.), 18.) + vec3(.3, .22, .3) * smoothstep(.0, .9, r.y) * step(1.5, kind) + vec3(.15, .1, .14) * rim);
        gl_FragColor = vec4(hazy(c, vAt), 1.);
      }`,
  })); mesh.frustumCulled = false; return mesh;
}

const CHEST = 3, HEAD = 5;
/** Who wears what: where the middle of the head is under the hat, and which bone carries it. */
type Worn = Record<Act, { row: number; crown: Three; wide: number }>;
/** What they have on: a top hat, a cape, a bow tie and a wand, a hat of bronze, and a beret. It moves with the bones, as a scarf does. */
export function worn(who: Worn, shared: Record<string, T.IUniform>, fine: boolean) {
  const { put, parts } = box(), round = fine ? 28 : 16, hold: number[] = []; let own: Act = 'magician', bone = HEAD;
  const add: Put = (shape, paint, kind) => { put(shape, paint, kind); for (let i = 0; i < shape.attributes.position.count; i++) hold.push(who[own].row, bone, ['magician', 'statue', 'mime'].indexOf(own), bone === HAND ? 1 : 0); return shape; };
  const head = (lean: number, tilt = 0) => { const { crown, wide } = who[own]; return new T.Matrix4().makeRotationFromEuler(new T.Euler(lean, 0, tilt)).scale(new T.Vector3(wide, 1, wide * 1.14)).setPosition(...crown); };
  topper(add, head(-0.1), BLACK, RED, round);
  bone = CHEST;
  const wide = 18, cape = new T.PlaneGeometry(1, 1, wide, 10), at = cape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    // Round the shoulders at the top, wide and in folds at the hem.
    const u = at.getX(i) * 2, down = 0.5 - at.getY(i), a = u * (1.5 - 0.25 * down), r = T.MathUtils.lerp(0.085, 0.27, T.MathUtils.smoothstep(down, 0, 0.16)) + 0.17 * down + 0.02 * down * Math.sin(u * 15);
    at.setXYZ(i, Math.sin(a) * r * 1.12, 1.525 - 0.075 * T.MathUtils.smoothstep(down, 0, 0.16) - 1.05 * down, -Math.cos(a) * r * 0.8 - 0.02);
  }
  cape.computeVertexNormals(); add(cape, BLACK, LINED);
  const collar = new T.CylinderGeometry(0.135, 0.092, 0.12, 20, 2, true, Math.PI * 0.42, Math.PI * 1.16).translate(0, 1.57, -0.015); add(collar, BLACK, LINED);
  for (const side of [-1, 1]) add(new T.ConeGeometry(0.03, 0.062, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.45).rotateZ(side * Math.PI / 2).translate(side * 0.032, 1.478, 0.108), RED, SHINE); add(new T.SphereGeometry(0.012, 8, 6).translate(0, 1.478, 0.112), RED, SHINE);
  bone = HAND;
  const { wrist, along, palm, side } = held[1], wand = new T.Matrix4().makeBasis(side, along.clone().addScaledVector(side, 0.25).normalize(), palm).setPosition(wrist.clone().addScaledVector(along, 0.1).addScaledVector(palm, 0.03));
  add(new T.CylinderGeometry(0.0065, 0.0065, 0.36, 8).translate(0, 0.13, 0).applyMatrix4(wand), BLACK, SHINE); for (const y of [-0.05, 0.31]) add(new T.CylinderGeometry(0.0075, 0.0075, 0.05, 8).translate(0, y, 0).applyMatrix4(wand), WHITE);
  own = 'statue'; bone = HEAD; topper(add, head(-0.06, 0.05), BRONZE, [0.15, 0.08, 0.03], round);
  own = 'mime'; const beret = new T.SphereGeometry(0.135, round, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1.06, 0.46, 1.06).translate(0, 0.045, 0), cloth = head(-0.16, 0.2); add(beret.applyMatrix4(cloth), RED); add(new T.CylinderGeometry(0.006, 0.008, 0.03, 6).translate(0, 0.115, 0).applyMatrix4(cloth), RED);
  const shape = mergeGeometries(parts); shape.setAttribute('hold', new T.Float32BufferAttribute(hold.flatMap((_, i) => i % 4 ? [] : [hold[i], hold[i + 1]]), 2)); shape.setAttribute('whose', new T.Float32BufferAttribute(hold.flatMap((_, i) => i % 4 ? [] : [hold[i + 2], hold[i + 3]]), 2));
  const on = { value: new T.Vector3(1, 1, 1) }, wands = { value: 0 };
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { ...shared, on, wand: wands }, side: T.DoubleSide,
    vertexShader: `${JOINT} uniform vec3 on; uniform float wand; attribute vec4 paint; attribute vec2 whose; varying vec3 vAt, vN; varying vec4 vPaint; flat varying int vRow;
      void main() {
        int bone = int(hold.y); vec3 p = pose(cell(1)), was_ = pose(cell(2)); vec4 stand = cell(0), q = swing(p, bone); float was = cell(10).x, low = smoothstep(1.4, .45, position.y); vec3 from = position;
        if (paint.a > 4.5) from += low * vec3(.02 * sin(time * 1.3 + position.x * 5.), 0., -.035 + .03 * sin(time * 1.7 + position.x * 9.));
        vec3 at = spin(q, from) + shift(p, bone), n = spin(q, normal); if (was > .002) at = mix(at, spin(swing(was_, bone), from) + shift(was_, bone), was);
        float c = cos(stand.z), s = sin(stand.z); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); at = turn * at * stand.w + vec3(stand.x, fract(cell(10).y), stand.y);
        vAt = at; vN = turn * n; vPaint = paint; vRow = int(hold.x); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); if (on[int(whose.x)] < .5 || whose.y > wand) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `uniform sampler2D rows; uniform vec3 flash; varying vec3 vAt, vN; varying vec4 vPaint; flat varying int vRow; ${haze} ${thin}
      void main() {
        if (thin(vAt, .75, 1.2)) discard;
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), c = vPaint.rgb; bool inside = !gl_FrontFacing; if (inside) n = -n; if (vPaint.a > 4.5 && !inside) c = vec3(.17, .02, .3);
        vec4 a = texelFetch(rows, ivec2(4, vRow), 0), b = texelFetch(rows, ivec2(5, vRow), 0), d = texelFetch(rows, ivec2(6, vRow), 0); vec3 l = vec3(a.w, d.w, b.w), r = reflect(-v, n); float rim = pow(1. - max(dot(n, v), 0.), 3.);
        vec3 light = vec3(.05, .058, .1) * (.6 + .4 * n.y) + a.rgb * (.25 + .95 * max(dot(n, l), 0.)) + b.rgb * (.12 + .9 * max(dot(n, d.xyz), 0.)) + flash * .4, sum = c * light * 1.5 + (a.rgb * .16 + b.rgb * .14 + .02) * rim;
        if (vPaint.a > 1.5 && vPaint.a < 2.5) sum += (c * 2.4 + .035) * (a.rgb * pow(max(dot(r, l), 0.), 12.) * 1.6 + b.rgb * pow(max(dot(r, d.xyz), 0.), 10.) + vec3(.3, .25, .32) * smoothstep(-.1, .9, r.y));
        gl_FragColor = vec4(hazy(sum, vAt), 1.);
      }`,
  })); mesh.frustumCulled = false;
  return { mesh, on: on.value, wand: wands };
}

/** Hats for a crew of dancers: black, with a dip in the crown and a red band. `cloth` is what the others wear. */
export function trilbies(heads: { row: number; crown: Three; wide: number }[], cloth: T.Material) {
  const { put, parts } = box(), hold: number[] = [];
  for (const { row, crown, wide } of heads) {
    const at = new T.Matrix4().makeRotationFromEuler(new T.Euler(-0.02, 0, -0.1)).scale(new T.Vector3(wide, 1, wide * 1.14)).setPosition(...crown), add: Put = (shape, paint, kind) => { shape.applyMatrix4(at); for (let i = 0; i < shape.attributes.position.count; i++) hold.push(row, HEAD); return put(shape, paint, kind); };
    const dome = new T.LatheGeometry([[0.102, 0], [0.1, 0.05], [0.09, 0.098], [0.068, 0.112], [0, 0.092]].map(([r, y]) => new T.Vector2(r, y)), 22), tip = dome.attributes.position; for (let i = 0; i < tip.count; i++) if (tip.getZ(i) > 0.02 && tip.getY(i) > 0.04) tip.setX(i, tip.getX(i) * 0.8); add(dome, BLACK);
    add(new T.CylinderGeometry(0.1035, 0.1045, 0.032, 22, 1, true).translate(0, 0.018, 0), RED, SHINE);
    const rim = new T.RingGeometry(0.098, 0.158, 22, 2).rotateX(-Math.PI / 2), edge = rim.attributes.position; for (let i = 0; i < edge.count; i++) { const z = edge.getZ(i); edge.setY(i, z > 0 ? -0.9 * z * z : 1.1 * z * z); } rim.computeVertexNormals(); add(rim, BLACK);
  }
  const shape = mergeGeometries(parts); parts.forEach(part => part.dispose()); shape.setAttribute('hold', new T.Float32BufferAttribute(hold, 2));
  // The statue never leaves the square, and neither do these.
  shape.setAttribute('whose', new T.Float32BufferAttribute(hold.map((_, i) => i % 2 ? 0 : 1), 2)); const mesh = new T.Mesh(shape, cloth); mesh.frustumCulled = false; return mesh;
}
