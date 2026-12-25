import * as T from 'three';
import { ground } from './ground';
import type { Lights } from './light';
import { lying } from './season';
import { shine } from './stone';

type Lit = { fallen: { value: T.Texture }; field: { value: T.Vector4 } };
const WIDE = 38, TALL = 15;

/**
 * Snow coming down. The flakes live in one box that travels with the camera:
 * whoever leaves it on one side comes in again on the other, so a couple of
 * thousand of them fill the whole square. Near a lamp they shine.
 */
export function snowfall(time: { value: number }, high: { value: number }, light: Lights, { fallen, field }: Lit, many: number) {
  const spots = new Float32Array(many * 3).map(Math.random), seeds = new Float32Array(many).map(Math.random), shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(spots, 3)); shape.setAttribute('seed', new T.BufferAttribute(seeds, 1));
  const flakes = new T.Points(shape, new T.ShaderMaterial({
    uniforms: { time, high, fallen, field, flash: light.flash }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform sampler2D fallen; uniform vec4 field; uniform vec3 flash; uniform float time, high; attribute float seed; varying vec4 c; varying float soft;
      void main() {
        vec3 box = vec3(${WIDE}., ${TALL}., ${WIDE}.); float fast = .75 + .75 * fract(seed * 17.);
        // The wind comes and goes, and each flake swings on its own way down.
        vec3 at = position * box + vec3(time * .55 + 1.6 * sin(time * .13) + .35 * sin(time * (.7 + seed) + seed * 40.), -time * fast, time * .2 + .35 * cos(time * (.6 + seed * .8) + seed * 90.));
        vec2 round_ = cameraPosition.xz - normalize(vec2(viewMatrix[0][2], viewMatrix[2][2]) + 1e-5) * box.x * .36;
        at.y = mod(at.y, box.y); at.xz = mod(at.xz - round_, box.xz) - box.xz * .5 + round_;
        vec4 q = viewMatrix * vec4(at, 1.); gl_Position = projectionMatrix * q; float away = max(-q.z, .1), r = high * projectionMatrix[1][1] * .5 * (.034 + .04 * fract(seed * 7.)) / away;
        // Lamps light the air below them and a little above.
        vec3 lamp = texture2D(fallen, (at.xz - field.xy) / field.zw).rgb; lamp *= lamp * 1.5 * exp(-max(at.y - 3.4, 0.) * .55);
        gl_PointSize = clamp(r, 2., 26.); soft = smoothstep(2.5, 9., r);
        vec2 rim = abs(at.xz - round_) / box.xz * 2.; float seen = min(1., r * r / 3.) * smoothstep(.5, 1.6, away) * smoothstep(1., .8, max(rim.x, rim.y)) * smoothstep(box.y, box.y - 3., at.y);
        c = vec4(vec3(.36, .33, .44) + lamp + flash * .8, .85 * seen); }`,
    fragmentShader: 'varying vec4 c; varying float soft; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c.rgb, c.a * smoothstep(1., mix(.1, .45, 1. - soft), d)); }',
  }));
  flakes.frustumCulled = false; flakes.renderOrder = 8; return flakes;
}

type Walker = { x: number; z: number; asideX: number; asideZ: number; face: number; speed: number; hidden: boolean; seat?: unknown };
/** How long it takes the snow to fill a footprint again, in seconds. */
const FILLS = 240;

/** The prints people leave behind them in the snow, each a dent in it that darkens the ground it lies on. The oldest makes way for the next. */
export function tracks(time: { value: number }, light: Lights, many: number) {
  const prints = new Float32Array(many * 4).fill(-1e4), at = new T.InstancedBufferAttribute(prints, 4), shape = new T.InstancedBufferGeometry(), last = new Map<number, [x: number, z: number, foot: number]>();
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); shape.setIndex([0, 2, 1, 0, 3, 2]); shape.setAttribute('print', at); shape.instanceCount = 0;
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { time, places: { value: light.places }, reaches: { value: light.reaches } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor,
    vertexShader: `
      uniform float time; uniform vec4 places[${light.places.length}]; uniform float reaches[${light.places.length}]; attribute vec4 print; varying vec2 on; varying float deep; ${shine} ${lying(light.places.length)}
      void main() {
        float s = sin(print.z), c = cos(print.z), away = distance(cameraPosition.xz, print.xy); on = position.xz; vec3 at = vec3(print.x, .012, print.y) + vec3(c * on.x * .13 + s * on.y * .225, 0., -s * on.x * .13 + c * on.y * .225);
        // There is only a print where there is snow to step into.
        deep = smoothstep(.35, .75, lying(print.xy, length((print.xy - vec2(0., ${ground.z.toFixed(1)})) / vec2(${ground.rx.toFixed(1)}, ${ground.rz.toFixed(1)})))) * smoothstep(${FILLS}., ${FILLS / 2}., time - print.w) * smoothstep(34., 20., away);
        gl_Position = deep < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.); }`,
    fragmentShader: `varying vec2 on; varying float deep;
      float sole(vec2 p) { return min(length((p - vec2(0., .3)) * vec2(1.35, 1.)) - .5, length((p + vec2(0., .52)) * vec2(1.6, 1.)) - .32); }
      void main() { float in_ = sole(on), rim = sole(on + vec2(.12, .1)); gl_FragColor = vec4(vec3(1.) - deep * (smoothstep(.06, -.08, in_) * vec3(.66, .6, .48) * (1. - .45 * smoothstep(-.05, .16, rim)) - .16 * smoothstep(.2, .05, in_) * smoothstep(-.02, .08, in_)), 1.); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 6; let next = 0;
  return {
    mesh,
    step(people: Map<number, Walker>, eye: T.Vector3) {
      let from = many, to = -1;
      for (const [n, one] of people) {
        if (one.speed < 0.4 || one.hidden || one.seat) continue;
        const x = one.x + one.asideX, z = one.z + one.asideZ, was = last.get(n); if (Math.abs(x - eye.x) + Math.abs(z - eye.z) > 60) continue;
        if (!was) { last.set(n, [x, z, 1]); continue; }
        const long = Math.hypot(x - was[0], z - was[1]); if (long < (one.speed > 2 ? 1.05 : 0.66)) continue;
        const foot = -was[2]; was[0] = x; was[1] = z; was[2] = foot; if (long > 3) continue;
        prints.set([x + Math.cos(one.face) * 0.1 * foot, z - Math.sin(one.face) * 0.1 * foot, one.face - 0.12 * foot, time.value], next * 4); from = Math.min(from, next); to = Math.max(to, next); next = (next + 1) % many; shape.instanceCount = Math.max(shape.instanceCount, to + 1);
      }
      if (last.size > people.size * 2 + 50) for (const n of last.keys()) if (!people.has(n)) last.delete(n);
      if (to >= 0) { at.addUpdateRange(from * 4, (to - from + 1) * 4); at.needsUpdate = true; }
    },
  };
}

/**
 * The snow that hangs over the ledges of the town hall, which is all of it that
 * shows from below. tools/square-world/ledges.mjs found where: two ends, the way
 * the wall under it looks, and the light on it. It is made to fit the stone of the
 * hall, so it takes part in the light show.
 */
export function drifts(data: ArrayBuffer) {
  const view = new DataView(data), at: number[] = [], way: number[] = [], lit: number[] = [], index: number[] = [], lump = (x: number, y: number, z: number) => 0.5 + 0.5 * Math.sin(x * 2.1 + z * 1.7 + Math.sin(x * 0.9 + y) * 2) * Math.sin(y * 1.3 + x * 0.73 + z * 1.1);
  for (let line = 0; line < data.byteLength; line += 20) {
    const [a, b] = [0, 6].map(from => [0, 2, 4].map(k => view.getInt16(line + from + k, true) / 400)), [ox, oz] = [12, 13].map(k => view.getInt8(line + k) / 127), glow = [14, 17].map(from => [0, 1, 2].map(k => (view.getUint8(line + from + k) / 255) ** 2 * 4));
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), parts = Math.max(1, Math.round(long / 0.55)), big = Math.min(1.7, 0.7 + long * 0.16), first = at.length / 3;
    for (let i = 0; i <= parts; i++) {
      const t = i / parts, [x, y, z] = a.map((v, k) => v + (b[k] - v) * t), much = big * (0.55 + 0.75 * lump(x, y, z)) * (long > 1 && (i === 0 || i === parts) ? 0.55 : 1), light = glow[0].map((v, k) => v + (glow[1][k] - v) * t), most = Math.max(...light, 1e-4), k = Math.min(1, Math.sqrt(most / 8));
      for (const [out, up, n] of [[-0.34, 0.02, 1], [-0.1, 0.27, 0.98], [0.07, 0.17, 0.76], [0.05, -0.06, 0.66]]) {
        const flat = Math.sqrt(1 - n * n); at.push((x + ox * out * (0.4 + 0.6 * much)) / 65.534, (y + up * much) / 65.534, (z + oz * out * (0.4 + 0.6 * much) + 15) / 65.534); way.push(ox * flat, n, oz * flat); lit.push(...light.map(v => v / most), k * (n > 0.9 ? 0.8 : 1));
      }
      if (i) for (let q = 0; q < 3; q++) { const now = first + i * 4 + q, was = now - 4; index.push(was, now, was + 1, was + 1, now, now + 1); }
    }
  }
  const shape = new T.BufferGeometry(), count = at.length / 3;
  for (const [name, values, size] of [['position', at, 3], ['normal', way, 3], ['lit', lit, 4], ['mat', new Array(count).fill(0), 1], ['face', new Array(count * 2).fill(0), 2]] as const) shape.setAttribute(name, new T.Float32BufferAttribute(values, size));
  shape.setIndex(index); shape.boundingSphere = new T.Sphere(new T.Vector3(0, 0.2, -0.6), 2); return shape;
}
