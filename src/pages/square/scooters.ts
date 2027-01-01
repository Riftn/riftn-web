import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DOCKS, heading } from './ground';
import { block, board, box, LAMP, PLAIN, SHINE, SNOW, type Paint } from './kit';
import { haze, thin } from './light';
import { BAR, DECK, LEAN, STEER } from './ride';
import { winter } from './season';

const WHEEL = 0.105, FRONT = 0.5, REAR = -0.46;
const DARK: Paint = [0.022, 0.024, 0.03], RUBBER: Paint = [0.012, 0.012, 0.014], STEEL: Paint = [0.3, 0.32, 0.36], BEAM: Paint = [3.2, 3.1, 2.8], STOP: Paint = [2.6, 0.12, 0.08];
/** The colours they come in, and what glows under the deck. */
export const COLOURS: Paint[] = [[0.05, 0.42, 0.36], [0.62, 0.17, 0.02], [0.3, 0.07, 0.5], [0.5, 0.48, 0.44], [0.5, 0.03, 0.09]];
const OWN = 8, GLOW = 9;
/** Which part turns with what. */
const FIXED = 0, BARS = 1, FORE = 2, AFT = 3;

/** One scooter that looks along z, standing on the ground. `own` is its colour, or left open for the one who rides it. */
function build(round: number, own?: Paint) {
  const { put, parts } = box(), turns: number[] = [], paint = own ?? [1, 1, 1], coat = own ? SHINE : OWN, lit = own ? LAMP : GLOW;
  const add = (shape: T.BufferGeometry, colour: Paint, kind: number, part = FIXED) => { put(shape, colour, kind); for (let i = 0; i < shape.attributes.position.count; i++) turns.push(part); };
  const rod = (from: [number, number], to: [number, number], thick: number, colour: Paint, kind: number, part: number) => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]); add(new T.CylinderGeometry(thick, thick * 1.08, long, 12).rotateX(Math.atan2(to[1] - from[1], to[0] - from[0])).translate(0, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2), colour, kind, part);
  };
  // The deck with a grip on top, light along both sides, and a nose that goes up to the fork.
  add(block(0, DECK - 0.03, -0.08, 0.15, 0.05, 0.66), paint, coat); add(block(0, DECK - 0.002, -0.08, 0.135, 0.006, 0.62), DARK, PLAIN);
  for (const side of [-1, 1]) add(block(side * 0.077, DECK - 0.045, -0.08, 0.006, 0.012, 0.56), own ? own.map(v => v * 3.2 + 0.1) as Paint : paint, lit);
  add(new T.BoxGeometry(0.09, 0.045, 0.24).rotateX(-0.72).translate(0, DECK + 0.04, 0.325), paint, coat);
  rod([0.17, 0.455], [0.34, 0.425], 0.032, paint, coat, FIXED);
  // The bar with its grips, a lamp in front, and a bell.
  rod([0.3, 0.435], [BAR.y, BAR.z], 0.02, paint, coat, BARS); add(new T.CylinderGeometry(0.013, 0.013, 0.5, 10).rotateZ(Math.PI / 2).translate(0, BAR.y, BAR.z), STEEL, SHINE, BARS);
  for (const side of [-1, 1]) { add(new T.CylinderGeometry(0.018, 0.018, 0.12, 10).rotateZ(Math.PI / 2).translate(side * BAR.x, BAR.y, BAR.z), RUBBER, PLAIN, BARS); add(block(side * 0.045, 0.17, FRONT - 0.005, 0.012, 0.17, 0.03), DARK, SHINE, BARS); }
  add(block(0, BAR.y + 0.012, BAR.z + 0.005, 0.085, 0.035, 0.05), DARK, SHINE, BARS); add(new T.SphereGeometry(0.02, 10, 8).translate(0.1, BAR.y + 0.025, BAR.z), STEEL, SHINE, BARS);
  add(new T.CylinderGeometry(0.03, 0.026, 0.04, 14).rotateX(Math.PI / 2).translate(0, BAR.y - 0.1, BAR.z + 0.045), DARK, SHINE, BARS); add(new T.CircleGeometry(0.025, 14).translate(0, BAR.y - 0.1, BAR.z + 0.066), BEAM, LAMP, BARS);
  // Mudguards, and a red light at the back.
  for (const [z, part] of [[FRONT, BARS], [REAR, FIXED]] as const) add(new T.CylinderGeometry(WHEEL + 0.018, WHEEL + 0.018, 0.07, 14, 1, true, part ? -0.9 : -0.6, 1.5).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, WHEEL, z), DARK, SHINE, part);
  add(block(0, 0.215, REAR - 0.075, 0.05, 0.02, 0.012), STOP, LAMP); rod([DECK - 0.04, -0.4], [WHEEL, REAR], 0.03, DARK, SHINE, FIXED);
  for (const [z, part] of [[FRONT, FORE], [REAR, AFT]] as const) {
    add(new T.TorusGeometry(WHEEL - 0.022, 0.022, 8, round).rotateY(Math.PI / 2).translate(0, WHEEL, z), RUBBER, PLAIN, part); add(new T.CylinderGeometry(0.03, 0.03, 0.05, 12).rotateZ(Math.PI / 2).translate(0, WHEEL, z), STEEL, SHINE, part);
    for (let i = 0; i < 3; i++) add(new T.BoxGeometry(0.022, 0.15, 0.02).rotateX(i * Math.PI / 3).translate(0, WHEEL, z), STEEL, SHINE, part);
  }
  const all = mergeGeometries(parts); parts.forEach(part => part.dispose()); all.setAttribute('part', new T.Float32BufferAttribute(turns, 1)); return all;
}

/** The racks, each with five scooters in it and a sign over them, for the one mesh all stands share. They look along z. */
export const racks = (fine: boolean) => DOCKS.map((at, which) => {
  const { put, parts } = box(), own: Paint = [0.03, 0.16, 0.2];
  put(block(0, 0.02, 0.05, 3.5, 0.04, 1.7), [0.05, 0.055, 0.075]);
  for (const side of [-1, 1]) { put(block(side * 1.74, 0.045, 0.05, 0.03, 0.012, 1.7), [0.2, 1.5, 1.3], LAMP); put(new T.CylinderGeometry(0.04, 0.05, 2.5, 12).translate(side * 1.12, 1.25, -0.74), DARK, SHINE); }
  put(block(0, 0.1, -0.62, 3.1, 0.06, 0.06), STEEL, SHINE);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.62; for (const side of [-1, 1]) put(block(x + side * 0.05, 0.2, -0.5, 0.014, 0.3, 0.26), STEEL, SHINE);
    const one = build(fine ? 20 : 12, COLOURS[(i + which * 2) % COLOURS.length]); one.deleteAttribute('part'); parts.push(one.rotateZ(0.05).rotateY(Math.PI).translate(x, 0.04, 0.02));
  }
  board(put, 5, 0, 2.3, -0.72, 2.2, own);
  if (winter) put(new T.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.07, 0.07).translate(0, 2.58, -0.72), SNOW);
  const part = mergeGeometries(parts); parts.forEach(each => each.dispose()); return { part, at: { ...at, face: heading(at) } };
});

/** Every scooter that somebody rides, in one draw. It goes where the row of its rider says, in the same light. */
export function scooters(scene: T.Scene, shared: Record<string, T.IUniform>, most: number) {
  const one = build(16), shape = new T.InstancedBufferGeometry(); shape.setIndex(one.index); for (const name of ['position', 'normal', 'paint', 'part']) shape.setAttribute(name, one.attributes[name]);
  const per = (size: number) => new T.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute, how = per(4), own = per(3); shape.setAttribute('how', how); shape.setAttribute('own', own); shape.instanceCount = 0;
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: shared, side: T.DoubleSide,
    // how: whose it is, how far it leans, how far its wheels have turned, and how much of it is there yet.
    vertexShader: `uniform sampler2D rows; attribute vec4 paint, how; attribute vec3 own; attribute float part; varying vec3 vAt, vN, vOwn, vOwner; varying vec4 vPaint; flat varying int vRow;
      vec4 cell(int i) { return texelFetch(rows, ivec2(i, int(how.x + .5)), 0); }
      void main() {
        vec3 at = position, n = normal;
        if (part > 1.5) { vec3 hub = vec3(0., ${WHEEL}, part < 2.5 ? ${FRONT} : ${REAR}); float c = cos(how.z), s = sin(how.z); mat3 roll = mat3(1., 0., 0., 0., c, s, 0., -s, c); at = roll * (at - hub) + hub; n = roll * n; }
        if (part > .5 && part < 2.5) { float a = how.y * ${STEER}, c = cos(a), s = sin(a); mat3 steer = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec3 tube = vec3(0., 0., .43); at = steer * (at - tube) + tube; n = steer * n; }
        float a = -how.y * ${LEAN}, lc = cos(a), ls = sin(a); mat3 lean = mat3(lc, ls, 0., -ls, lc, 0., 0., 0., 1.);
        vec4 stand = cell(0); float c = cos(stand.z), s = sin(stand.z); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c) * lean;
        vAt = turn * at * stand.w * how.w + vec3(stand.x, fract(cell(10).y) * 16., stand.y); vN = turn * n; vPaint = paint; vOwn = own; vRow = int(how.x + .5); vOwner = vec3(stand.x, clamp(cameraPosition.y, 0., 1.7), stand.y); gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
      }`,
    fragmentShader: `uniform sampler2D rows; uniform vec3 flash; varying vec3 vAt, vN, vOwn, vOwner; varying vec4 vPaint; flat varying int vRow; ${haze} ${thin}
      void main() {
        if (thin(vOwner, .8, 1.5)) discard;
        float kind = vPaint.a; if (kind > .5 && kind < 1.5 || kind > 8.5) { gl_FragColor = vec4(hazy(kind > 8.5 ? vOwn * 3.2 + .1 : vPaint.rgb, vAt), 1.); return; }
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), c = kind > 7.5 ? vOwn : vPaint.rgb; if (dot(n, v) < 0.) n = -n;
        vec4 a = texelFetch(rows, ivec2(4, vRow), 0), b = texelFetch(rows, ivec2(5, vRow), 0), d = texelFetch(rows, ivec2(6, vRow), 0); vec3 l = vec3(a.w, d.w, b.w), r = reflect(-v, n); float rim = pow(1. - max(dot(n, v), 0.), 3.);
        vec3 light = vec3(.09, .1, .17) * (.6 + .4 * n.y) + a.rgb * (.35 + .95 * max(dot(n, l), 0.)) + b.rgb * (.15 + .9 * max(dot(n, d.xyz), 0.)) + flash * .4, sum = c * light * 1.5 + (a.rgb * .16 + b.rgb * .14 + .02) * rim;
        if (kind > 1.5) sum += (c * 2.4 + .035) * (a.rgb * pow(max(dot(r, l), 0.), 12.) * 1.6 + b.rgb * pow(max(dot(r, d.xyz), 0.), 10.) + vec3(.3, .25, .32) * smoothstep(-.1, .9, r.y));
        gl_FragColor = vec4(hazy(sum, vAt), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  let count = 0;
  return {
    mesh,
    clear() { count = 0; },
    show(row: number, lean: number, rolled: number, size: number, colour: number) { if (count < most) { own.setXYZ(count, ...COLOURS[colour % COLOURS.length]); how.setXYZW(count++, row, lean, rolled, size); } },
    done() { shape.instanceCount = count; mesh.visible = count > 0; if (count) for (const each of [how, own]) { each.clearUpdateRanges(); each.addUpdateRange(0, count * each.itemSize); each.needsUpdate = true; } },
  };
}
/** How far the wheels turn for every metre, and round once. */
export const SPIN = 1 / WHEEL;
