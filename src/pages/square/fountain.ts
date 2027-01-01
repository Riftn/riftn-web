import * as T from 'three';
import { MIRROR } from './crowd';
import { lay, open, picture, unpacker, unzip } from './files';
import { FOUNTAIN } from './ground';
import { haze, type Lights } from './light';
import { WHITE, winter } from './season';
import { shine } from './stone';

/** Where the numbers of a shape lie in the file: from, how long, how many. */
type Shape = Record<'points' | 'index', [number, number, number]>;
type Plan = Record<'near' | 'far' | 'falls', Shape>;
/** How high the water stands, how far out it reaches, and how far the file's numbers go, in metres. */
export const LEVEL = 0.42, WATER = 5.16, REACH = 6;
/** How many rings on the water can be seen at once. */
const RINGS = 6;

/** Fetched once the square itself is there, so that nobody waits for it. */
export async function loadFountain(fine: boolean) {
  const [reader, data, bumps] = await Promise.all([unpacker(), unzip('/square/world/neptune.bin.gz'), picture(`/square/world/neptune${fine ? '-fine' : ''}.webp`)]);
  return { reader, data, bumps };
}

/** A spot in the pool for a coin from there: clear of the rocks, and never the same twice. */
export function landing(x: number, z: number, roll: () => number = Math.random): [number, number] {
  const turn = Math.atan2(x - FOUNTAIN.x, z - FOUNTAIN.z) + (roll() - 0.5) * 0.22, out = 4.45 + roll() * 0.45;
  return [FOUNTAIN.x + Math.sin(turn) * out, FOUNTAIN.z + Math.cos(turn) * out];
}

/** The pool's wall from the stones up over the rim and down into the water: how far out and how high, and whether it is laid flat. */
const WALL: [r0: number, y0: number, r1: number, y1: number, kind: number][] = [
  [5.78, 0, 5.78, 0.1, 2], [5.78, 0.1, 5.75, 0.13, 2], [5.75, 0.13, 5.5, 0.13, 2], [5.5, 0.13, 5.46, 0.2, 1], [5.46, 0.2, 5.4, 0.24, 1], [5.4, 0.24, 5.4, 0.44, 1], [5.4, 0.44, 5.46, 0.48, 1], [5.46, 0.48, 5.52, 0.5, 1],
  [5.52, 0.5, 5.54, 0.55, 1], [5.54, 0.55, 5.5, 0.6, 1], [5.5, 0.6, 5.18, 0.6, 1], [5.18, 0.6, 5.13, 0.56, 1], [5.13, 0.56, 5.13, 0.3, 1],
];
function basin(fine: boolean) {
  const p: number[] = [], n: number[] = [], uv: number[] = [], mat: number[] = [], lit: number[] = [], index: number[] = [], seg = fine ? 112 : 64;
  for (const [r0, y0, r1, y1, kind] of WALL) {
    const base = p.length / 3, slope = Math.hypot(r1 - r0, y1 - y0), out = (y1 - y0) / slope, up = (r0 - r1) / slope;
    for (let i = 0; i <= seg; i++) for (const [r, y, v] of [[r0, y0, 0], [r1, y1, slope]]) {
      const a = i / seg * Math.PI * 2; p.push(FOUNTAIN.x + Math.sin(a) * r, y, FOUNTAIN.z + Math.cos(a) * r); n.push(Math.sin(a) * out, up, Math.cos(a) * out);
      uv.push(...(up > 0.7 ? [Math.sin(a) * r, Math.cos(a) * r] : [a * 5.4, y + v * 0.01])); mat.push(kind); lit.push(1, 0.78, 0.55, 0.11);
    }
    for (let i = 0; i < seg; i++) { const q = base + i * 2; index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  const geometry = new T.BufferGeometry(); for (const [name, data, size] of [['position', p, 3], ['normal', n, 3], ['face', uv, 2], ['mat', mat, 1], ['lit', lit, 4]] as const) geometry.setAttribute(name, new T.Float32BufferAttribute(data, size));
  geometry.setIndex(index); return geometry;
}

/**
 * The wishing fountain in the middle of the square, after the Trevi in Rome:
 * the god of the sea on his shell, the wild horse with the man who holds it,
 * the calm one, the triton with his conch, the rocks, and the water that comes down over three bowls. One half of it
 * stands there twice, back to back, so it has a front wherever you come from.
 */
export async function fountain(renderer: T.WebGLRenderer, { reader, data, bumps }: Awaited<ReturnType<typeof loadFountain>>, { time, high, light, stone, fine }: { time: { value: number }; high: { value: number }; light: Lights; stone: T.Material; fine: boolean }) {
  const { head, part } = open<Plan>(data), group = new T.Group(), many = light.places.length; group.position.set(FOUNTAIN.x, LEVEL, FOUNTAIN.z); group.updateMatrixWorld();
  /** you: whoever the camera follows, and how much must be let through between the two. there: how much of it has appeared. */
  const you = { value: new T.Vector4(0, 1, 0, 0) }, there = { value: 0 }, map = { value: await lay(renderer, bumps, false, { generateMipmaps: true, anisotropy: 4 }) as T.Texture }, rings = { value: Array.from({ length: RINGS }, () => new T.Vector3(0, 0, -100)) }, wealth = { value: 0 };
  const turns = new T.InstancedBufferAttribute(new Float32Array([1, -1]), 1);
  const shape = ({ points: [at, length, count], index: [from, long, size] }: Shape, more: (shorts: T.InterleavedBuffer, bytes: T.InterleavedBuffer, signed: T.InterleavedBuffer, words: T.InterleavedBuffer) => Record<string, T.InterleavedBufferAttribute>) => {
    const raw = new ArrayBuffer(count * 12), faces = new Uint32Array(size), geometry = new T.InstancedBufferGeometry(); geometry.instanceCount = 2;
    reader.decodeVertexBuffer(new Uint8Array(raw), count, 12, part([at, length])); reader.decodeIndexBuffer(new Uint8Array(faces.buffer), size, 4, part([from, long]));
    const shorts = new T.InterleavedBuffer(new Int16Array(raw), 6), bytes = new T.InterleavedBuffer(new Uint8Array(raw), 12);
    geometry.setAttribute('position', new T.InterleavedBufferAttribute(shorts, 3, 0, true)); geometry.setAttribute('turn', turns);
    for (const [name, attribute] of Object.entries(more(shorts, bytes, new T.InterleavedBuffer(new Int8Array(raw), 12), new T.InterleavedBuffer(new Uint16Array(raw), 6)))) geometry.setAttribute(name, attribute);
    geometry.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(faces) : faces, 1)); return geometry;
  };
  // Whatever of it would stand between the camera and you is let through dot by dot.
  const gone = `
    uniform vec4 you; uniform float there; float dots() { return fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.0671106, .0058372)))); }
    bool lost(vec3 at) { if (there < 1. && dots() > there) return true; if (you.w < .01) return false; vec3 way = you.xyz - cameraPosition; float along = dot(at - cameraPosition, way) / dot(way, way); return along < .93 && dots() < you.w * smoothstep(2.1, 1.1, distance(at, cameraPosition + way * clamp(along, 0., 1.))); }`;
  /** The lamps in the pool and the one that hangs over it, seen from a spot of the half that looks at you. */
  const lamps = `
    vec3 lamp(vec3 p, vec3 n, vec3 at, vec3 color, float size, float wrap) { vec3 to = at - p; float d = length(to); return color * max((dot(n, to / d) + wrap) / (1. + wrap), 0.) / (1. + d * d / (size * size)); }`;
  const spots = 'c += lamp(p, n, vec3(-2.9, .5, 4.75), vec3(2.1, 1.42, .78), 1.55, .15) + lamp(p, n, vec3(3.2, .5, 4.6), vec3(1.5, .98, .52), 1.5, .15) + lamp(p, n, vec3(1.5, 3.4, 5.6), vec3(.95, .82, .66), 2.5, .1) + lamp(p, n, vec3(p.x * .4, .1, 4.6), vec3(.03, .36, .4), 1.1, .3);';

  const uniforms = { map, time, you, there, flash: light.flash, places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches } };
  const marble = (full: boolean) => new T.ShaderMaterial({
    uniforms, side: full ? T.FrontSide : T.DoubleSide,
    vertexShader: `
      uniform vec3 flash; uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}]; attribute float turn, ao, figure; ${full ? 'attribute vec2 face;' : ''} varying vec3 vAt, vP, vLight; varying float vAo, vTurn, vFigure; varying vec2 vUv; ${full ? '' : 'varying vec3 vN;'}
      void main() {
        vec3 p = position * ${REACH.toFixed(1)}, way = vec3(turn, 1., turn), at = (modelMatrix * vec4(p * way, 1.)).xyz; vP = p; vAo = ao; vTurn = turn; vFigure = figure; ${full ? 'vUv = vec2(face.x, 1. - face.y);' : 'vN = normal; vUv = vec2(0.);'}
        // The holograms and the fireworks light it as a whole: which way each stone leans is lost in the dark anyway.
        vec3 l = flash * .55; for (int i = 0; i < ${many}; i++) if (places[i].w > .01) { float r = distance(places[i].xyz, at) / reaches[i]; l += tints[i] * places[i].w / (1. + r * r * 3.) * max(0., 1. - r / 4.5); }
        vLight = l; vAt = at; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform float time; varying vec3 vAt, vP, vLight; varying float vAo, vTurn, vFigure; varying vec2 vUv; ${full ? '' : 'varying vec3 vN;'} ${haze} ${shine} ${gone} ${lamps} ${full ? `
      /** How high the stone lies there, and how it leans. */
      vec3 bumps(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f), d = 6. * f * (1. - f); float a = grain(i), b = grain(i + vec2(1, 0)), c = grain(i + vec2(0, 1)), e = grain(i + vec2(1, 1)); return vec3(mix(mix(a, b, u.x), mix(c, e, u.x), u.y), d * vec2(mix(b - a, e - c, u.y), mix(c - a, e - b, u.x))); }
      vec3 rough(vec2 q, float rock) {
        vec3 a = bumps(q * 2.6), b = bumps(q * 5.3 + 7.), c = bumps(q * 13.), e = bumps(q * 31.); float turn = b.x > .5 ? -1. : 1.;
        return (vec3(a.x, a.yz * 2.6) * .8 + vec3(1. - abs(b.x * 2. - 1.), b.yz * 10.6 * turn) * .55 + vec3(c.x, c.yz * 13.) * .3) * rock + vec3(e.x, e.yz * 31.) * (.02 + .07 * rock);
      }` : ''}
      void main() {
        if (lost(vAt)) discard;
        vec3 told = ${full ? 'texture2D(map, vUv).rgb * 2. - 1.' : 'vN'}, n = normalize(told), p = vP, v = normalize((cameraPosition - vAt) * vec3(vTurn, 1., vTurn));
        // How long the arrow in the picture is tells how deep the spot lies: in a fold, between the curls, under an arm.
        float open_ = ${full ? 'clamp((length(told) - .4) / .58, 0., 1.)' : '1.'}, shade = ${full ? 'mix(vAo, .15 + .85 * open_, vFigure)' : 'vAo'};
        ${full ? `// What the chisel and the weather did to it is too fine for the shape: deep on the rocks, hardly there on the figures.
        float rock = 1. - vFigure, clear = smoothstep(17., 5., distance(cameraPosition, vAt)); float side = smoothstep(.4, .6, abs(n.x) / (abs(n.x) + abs(n.z) + .35 * abs(n.y) + .01)), bump = 0.; vec3 way = vec3(0.);
        if (side < 1.) { vec3 h = rough(vec2(p.x, p.y * 1.2 - p.z * .7), rock) * (1. - side); bump += h.x; way += vec3(h.y, h.z * 1.2, -h.z * .7); }
        if (side > 0.) { float to = sign(p.x); vec3 h = rough(vec2(p.z + 3., p.y * 1.2 - p.x * to * .7), rock) * side; bump += h.x; way += vec3(-h.z * .7 * to, h.z * 1.2, h.y); }
        n = normalize(n - (way - n * dot(way, n)) * .075 * clear);` : 'float rock = 0., bump = 0.;'}
        float stain = cloudy(p.xy * 1.7 + p.z) * .6 + cloudy(p.zy * vec2(5.1, 2.3) + p.x * 3.) * .4, crack = smoothstep(.05, .6, shade) * smoothstep(.0, .55, open_), statue = vFigure;
        // Travertine: nearly white where the rain washes it, brown in the cracks, green along the water.
        vec3 stone = mix(vec3(.3, .215, .13), vec3(.74, .67, .56), crack * (.72 + .4 * stain)); stone = mix(stone, vec3(.82, .78, .7), statue * .6); stone = mix(stone, vec3(.16, .2, .1), .75 * smoothstep(.3, .02, p.y + .16 * stain - .05));
        ${winter ? `stone = mix(stone, ${WHITE} * 1.15, .8 * smoothstep(.72, .95, n.y + .25 * (stain - .5)) * smoothstep(.55, .9, shade) * smoothstep(3.2, 2.2, length(p.xz * vec2(1., .55))));` : ''}
        vec3 c = vec3(.115, .12, .2) * (.6 + .4 * n.y) + vec3(.17, .105, .065) * (.75 + .25 * n.z) + vLight * (.6 + .4 * n.y) + vec3(.62, .43, .27) * max(dot(n, vec3(-.66, .52, .54)), 0.) + vec3(.07, .1, .2) * max(dot(n, vec3(.8, .3, .5)), 0.); ${spots}
        // Light off the water plays over whatever hangs above it.
        float play = cloudy(p.xz * 3.1 + vec2(time * .5, -time * .3)) * cloudy(p.zx * 4.3 - vec2(time * .4, time * .55)); c += vec3(.12, .8, .85) * play * exp(-p.y * 1.1) * (.55 - .45 * n.y);
        c *= .1 + .72 * shade; c *= .55 + .45 * shade; c *= mix(vec3(.3, .235, .2), vec3(1.), open_); stone *= 1. - rock * .5 * smoothstep(1.05, .45, bump); float wet = smoothstep(.4, .0, p.y), rim = pow(1. - max(dot(n, v), 0.), 4.);
        gl_FragColor = vec4(hazy(stone * c * (1. - .35 * wet) + c * rim * .1, vAt), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const near = new T.Mesh(shape(head.near, (_, bytes, __, words) => ({ ao: new T.InterleavedBufferAttribute(bytes, 1, 6, true), figure: new T.InterleavedBufferAttribute(bytes, 1, 7, true), face: new T.InterleavedBufferAttribute(words, 2, 4, true) })), marble(true));
  const far = new T.Mesh(shape(head.far, (_, bytes, signed) => ({ ao: new T.InterleavedBufferAttribute(bytes, 1, 6, true), figure: new T.InterleavedBufferAttribute(bytes, 1, 7, true), normal: new T.InterleavedBufferAttribute(signed, 3, 8, true) })), marble(false));
  // The wet ground gets the simple one, whichever stands there.
  const wall = new T.Mesh(basin(fine), stone); wall.position.set(-FOUNTAIN.x, -LEVEL, -FOUNTAIN.z); wall.layers.enable(MIRROR); const twin = new T.Mesh(far.geometry, far.material); twin.layers.set(MIRROR);

  // ---------------------------------------------------------------- the water
  const pool = new T.Mesh(new T.CircleGeometry(WATER, fine ? 96 : 56).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: { time, you, there, rings, wealth, flash: light.flash },
    vertexShader: 'varying vec3 vAt, vP; void main() { vP = position; vec4 at = modelMatrix * vec4(position, 1.); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: `
      uniform float time, wealth; uniform vec3 rings[${RINGS}], flash; varying vec3 vAt, vP; ${haze} ${shine} ${gone}
      /** How far a spot is from where the falls come down, the same for both sides. */
      float under(vec2 p) { p *= p.y < 0. ? -1. : 1.; vec2 a = vec2(max(abs(p.x) - 1.05, 0.), p.y - 3.98 + .16 * p.x * p.x), b = vec2(max(abs(p.x + 2.25) - .4, 0.), p.y - 3.75), c = vec2(max(abs(p.x - 2.35) - .8, 0.), p.y - 4.05), d = vec2(abs(p.x) - 4.25, max(abs(p.y) - .5, 0.)); return min(length(a), min(length(b), min(length(c), length(d))) + .12); }
      float swell(vec2 p) { return cloudy(p * 2.3 + vec2(time * .5, time * .22)) + cloudy(p.yx * 3.1 - vec2(time * .34, time * .46)) * .8 + cloudy(p * 6.7 + vec2(-time * .8, time * .6)) * .3; }
      /** The net of light on the bottom. */
      float net(vec2 p) { float a = abs(cloudy(p * 2.6 + time * .33) - .5), b = abs(cloudy(p.yx * 3.4 - time * .29 + 4.) - .5); return pow(1. - min(a + b, 1.), 9.); }
      void main() {
        if (lost(vAt)) discard;
        vec2 p = vP.xz; vec3 v = normalize(cameraPosition - vAt); float away = distance(cameraPosition, vAt), fall = under(p), rough = smoothstep(1.5, .1, fall), e = .03 + away * .002, far_ = smoothstep(34., 8., away);
        float h = swell(p); vec2 lean = vec2(swell(p + vec2(e, 0.)) - h, swell(p + vec2(0., e)) - h) / e * (.05 + .16 * rough) * far_;
        // Rings that run out from the falls, and from every coin.
        lean += normalize(p + 1e-4) * sin(fall * 17. - time * 7.) * .11 * exp(-fall * 1.5) * far_; float spark = 0.;
        for (int i = 0; i < ${RINGS}; i++) { float age = time - rings[i].z; if (age < 0. || age > 3.) continue; vec2 to = p - rings[i].xy; float d = length(to), front = d - age * .75; lean += to / max(d, .05) * sin(front * 26.) * exp(-front * front * 26.) * .5 * (1. - age / 3.); spark += exp(-d * d * 60.) * exp(-age * 5.) * 3.; }
        vec3 n = normalize(vec3(-lean.x, 1., -lean.y));
        // The bottom, half a metre down, bent by the water, with a lamp here and there and the coins of everybody who wished.
        vec3 into = refract(-v, n, .75); vec2 b = p + into.xz / max(-into.y, .3) * .5; float r = length(b), glow = exp(-pow(length(vec2(abs(b.x) - 3., abs(b.y) - 3.75)), 2.) * .55) + .55 * exp(-pow(length(vec2(abs(b.x) - 4.6, b.y)), 2.) * .8) + .4 * exp(-pow(length(vec2(b.x, abs(b.y) - 4.7)), 2.) * .9);
        vec3 c = mix(vec3(.012, .2, .25), vec3(.09, .86, .88), clamp(.2 + glow, 0., 1.)) * (.62 + 1.1 * net(b)) * mix(1., .62, smoothstep(4.7, 5.2, r)); c *= .8 + .35 * cloudy(b * 1.1 + 3.);
        vec2 id = floor(b * 11.), at = fract(b * 11.) - .5; float some = grain(id + 2.7), lies = step(1. - min(.17 + wealth, .4) * smoothstep(3.7, 4.5, r), some), seen_ = smoothstep(16., 5., away);
        at += (vec2(grain(id + 5.1), grain(id + 9.3)) - .5) * .45; float disc = smoothstep(.27, .2, length(at * vec2(1., 1. + .5 * some))) * lies * seen_, wink = pow(.5 + .5 * sin(time * (1. + some * 2.) + some * 91. + h * 9.), 10.);
        c = mix(c, mix(vec3(1.15, .72, .2), vec3(.85, .9, .88), step(.5, fract(some * 37.))) * (.45 + .5 * glow + 1.8 * wink), disc * .85);
        // The sky, the lamps of the square, and the lit rocks in it.
        vec3 back = reflect(-v, n); float bare = .02 + .98 * pow(1. - max(dot(n, v), 0.), 5.); vec3 sky = mix(vec3(.3, .2, .2), vec3(.06, .08, .17), smoothstep(0., .6, back.y)) + flash * .5; vec2 to = -normalize(p + 1e-4);
        sky += vec3(1., .78, .52) * smoothstep(.35, .9, dot(normalize(back.xz + 1e-4), to)) * smoothstep(1.2, .2, back.y) * .75; c = mix(c, sky, min(bare, .7));
        c += vec3(1.5, 1.2, .85) * pow(max(dot(back, normalize(vec3(-p.x * .3, 1.4, -p.y * .3))), 0.), 90.) * .8;
        // Froth under the falls.
        float froth = cloudy(p * 9. + vec2(time * 1.7, -time * 1.3)) * .6 + cloudy(p * 21. - time * 2.3) * .4; froth = smoothstep(.78, .3, fall + .55 * froth); c = mix(c, vec3(.78, .95, .94), froth * .85); c += spark * vec3(1.2, 1.3, 1.2);
        gl_FragColor = vec4(hazy(c, vAt), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const falls = new T.Mesh(shape(head.falls, (_, bytes, __, words) => ({ run: new T.InterleavedBufferAttribute(words, 1, 3, true), over: new T.InterleavedBufferAttribute(bytes, 2, 8, true) })), new T.ShaderMaterial({
    uniforms: { time, you, there, flash: light.flash }, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `attribute float turn, run; attribute vec2 over; varying vec3 vAt, vP; varying vec3 vRun; varying float vTurn; void main() { vec3 p = position * ${REACH.toFixed(1)}; vP = p; vTurn = turn; vRun = vec3(over, run * 8.); vec4 at = modelMatrix * vec4(p * vec3(turn, 1., turn), 1.); vAt = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; gl_Position.z -= .0004 * gl_Position.w; }`,
    fragmentShader: `
      uniform float time; uniform vec3 flash; varying vec3 vAt, vP, vRun; varying float vTurn; ${haze} ${shine} ${gone} ${lamps}
      void main() {
        if (lost(vAt)) discard;
        float steep = smoothstep(.25, .85, vRun.y), wide = abs(vP.z) < .9 ? vP.z : vP.x, down = vRun.z, quick = mix(.55, 2.6, steep), away = distance(cameraPosition, vAt), t = time * quick;
        // Threads of water: long and thin where it drops, broken where it runs over the stone.
        float a = cloudy(vec2(wide * 13. + vTurn * 5., down * 1.1 - time * 2.3)), b = cloudy(vec2(wide * 34., down * 2.2 - time * 3.4 + 7.)), lap = cloudy(vec2(wide * 6., down * 5. - time * .8)) * cloudy(vec2(wide * 9. + 3., down * 8. - time * 1.3));
        float thread = mix(b, a, .55), edge = smoothstep(0., .16, vRun.x + .1 * (a - .5)) * smoothstep(1., .84, vRun.x - .1 * (a - .5)) * smoothstep(0., .35, down);
        float white = mix(smoothstep(.2, .55, lap) * .5, smoothstep(.3, .72, thread), steep), low = smoothstep(.42, .0, vP.y); white = max(white, low * steep * .85);
        float thick = edge * mix(.2 + .55 * white, .3 + .7 * white, steep);
        vec3 p = vP, n = normalize(vec3(p.x * .12 + (a - .5) * .5, 1. - .75 * steep, .3 + steep)), c = vec3(.1, .13, .22) + flash * .4; ${spots}
        vec3 seen_ = mix(vec3(.12, .4, .43), vec3(.95, .98, .97), white) * (c * .7 + vec3(.07, .15, .17)) + vec3(1., .95, .85) * pow(b, 7.) * .7 * steep;
        gl_FragColor = vec4(hazy(seen_, vAt), thick);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  falls.renderOrder = 6;
  // Spray where it comes down, and the drops that jump out of it.
  const count = fine ? 150 : 60, seeds = new Float32Array(count * 4), rest = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { const side = i % 2 ? 1 : -1, kind = Math.random(), x = kind < 0.68 ? (Math.random() - 0.5) * 2.5 : kind < 0.82 ? -2.25 + (Math.random() - 0.5) * 0.8 : 2.35 + (Math.random() - 0.5) * 1.5, z = kind < 0.68 ? 4.02 - 0.16 * x * x : 3.85; seeds.set([x * side, z * side, Math.random(), i % 5 ? 1 : 0], i * 4); }
  const spray = new T.BufferGeometry(); spray.setAttribute('position', new T.BufferAttribute(rest, 3)); spray.setAttribute('seed', new T.BufferAttribute(seeds, 4));
  const mist = new T.Points(spray, new T.ShaderMaterial({
    uniforms: { time, high, there }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, high, there; attribute vec4 seed; varying float a, soft;
      void main() { float t = fract(time * mix(.45, 1.5, seed.w) + seed.z * 17.), out_ = sign(seed.y), some = fract(seed.z * 91.); vec3 p = seed.w > .5 ? vec3(seed.x + (some - .5) * .9 * t, (.9 + 1.1 * some) * t - 2.6 * t * t, seed.y + out_ * (.1 + .75 * seed.z) * t) : vec3(seed.x + (some - .5) * .5 * t, .1 + .6 * t, seed.y + out_ * .35 * t);
        vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; float r = high * projectionMatrix[1][1] * .5 / max(-q.z, .5) * (seed.w > .5 ? .022 : .55 + .7 * t); soft = 1. - seed.w; gl_PointSize = clamp(r, 1., 220.); a = there * (seed.w > .5 ? .7 * step(0., p.y) * min(1., r) : .05 * sin(t * 3.1416)); }`,
    fragmentShader: 'varying float a, soft; void main() { float d = length(gl_PointCoord - .5) * 2., f = max(0., 1. - d * d); gl_FragColor = vec4(vec3(.85, .97, 1.) * a * mix(f, f * f, soft), 1.); }',
  })); mist.renderOrder = 8;
  for (const mesh of [near, far, twin, wall, pool, falls, mist]) { mesh.frustumCulled = false; group.add(mesh); }

  const ball = new T.Sphere(new T.Vector3(FOUNTAIN.x, 2.4, FOUNTAIN.z), 6.6), view = new T.Frustum(), both = new T.Matrix4(), eye = new T.Vector3(), way = new T.Vector2(); let ring = 0;
  return {
    group,
    /** you: where whoever the camera follows stands, or nothing while it films on its own. */
    step(dt: number, camera: T.PerspectiveCamera, at: { x: number; z: number } | null) {
      there.value = Math.min(1, there.value + dt * 0.9); view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); eye.setFromMatrixPosition(camera.matrixWorld);
      const away = Math.hypot(eye.x - FOUNTAIN.x, eye.z - FOUNTAIN.z), seen = view.intersectsSphere(ball), close = away < (fine ? 27 : 18);
      near.visible = seen && close; far.visible = seen && !close; pool.visible = falls.visible = seen; mist.visible = seen && away < 40;
      // Only when the line from the camera to you runs through it.
      let through = 0;
      if (at) { way.set(at.x - eye.x, at.z - eye.z); const long = way.lengthSq() || 1, part_ = T.MathUtils.clamp(((FOUNTAIN.x - eye.x) * way.x + (FOUNTAIN.z - eye.z) * way.y) / long, 0, 1); through = 1 - T.MathUtils.smoothstep(Math.hypot(eye.x + way.x * part_ - FOUNTAIN.x, eye.z + way.y * part_ - FOUNTAIN.z), 4.4, 5.6); you.value.set(at.x, 1.4, at.z, you.value.w); }
      you.value.w += (through - you.value.w) * (1 - Math.exp(-9 * dt));
    },
    /** A coin goes in there, so many seconds from now. */
    splash(x: number, z: number, after = 0) { rings.value[ring++ % RINGS].set(x - FOUNTAIN.x, z - FOUNTAIN.z, time.value + after); wealth.value = Math.min(0.2, wealth.value + 0.004); },
  };
}
export type Fountain = Awaited<ReturnType<typeof fountain>>;
