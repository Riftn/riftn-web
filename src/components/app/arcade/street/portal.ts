/** The way into a game: a clean opening with a sheet of light in it, and the game's own world behind. */
import * as THREE from 'three';

/** Metres. */
export const ARCH = { width: 2.3, height: 2.62, rim: 0.3 };
const HALF = ARCH.width / 2, SPRING = ARCH.height - HALF;

/** How far a point is from the edge of the arch: below zero inside it. */
const EDGE = /* glsl */`
  float edge(vec2 p) { return p.y > ${SPRING.toFixed(3)} ? length(p - vec2(0., ${SPRING.toFixed(3)})) - ${HALF.toFixed(3)} : abs(p.x) - ${HALF.toFixed(3)}; }
`;
const HAZE = /* glsl */`uniform float carry; float haze(float far) { return 1. - .75 * smoothstep(22., 78., far / carry); }`;
/** Where the eye is, in the portal's own metres. Works for the reflection too. */
const SEEN = /* glsl */`
  varying vec3 at; varying vec3 from; varying float far;
  void main() {
    at = position;
    from = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
    vec4 seen = modelViewMatrix * vec4(position, 1.);
    far = -seen.z;
    gl_Position = projectionMatrix * seen;
  }
`;

const arch = (out: number, path: THREE.Path = new THREE.Shape()) => {
  path.moveTo(-HALF - out, 0);
  path.lineTo(-HALF - out, SPRING);
  path.absarc(0, SPRING, HALF + out, Math.PI, 0, true);
  path.lineTo(HALF + out, 0);
  path.closePath();
  return path;
};
const ring = (inner: number, outer: number, deep: number, bevel: number) => {
  const shape = arch(outer) as THREE.Shape;
  shape.holes.push(arch(inner, new THREE.Path()));
  return new THREE.ExtrudeGeometry(shape, { depth: deep, curveSegments: 28, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
};

/** Soft clouds that tile, so no portal has to work out its own. */
const clouds = () => {
  const size = 128, data = new Uint8Array(size * size * 4);
  let seed = 4711;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let part = 0; part < 4; part++) {
    const sum = new Float32Array(size * size);
    for (const [cells, weight] of [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]]) {
      const grid = Float32Array.from({ length: cells * cells }, next);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / size * cells, v = y / size * cells, i = Math.floor(u), j = Math.floor(v), a = (u - i) ** 2 * (3 - 2 * (u - i)), b = (v - j) ** 2 * (3 - 2 * (v - j));
        const read = (p: number, q: number) => grid[(q % cells) * cells + p % cells];
        sum[y * size + x] += weight * ((read(i, j) * (1 - a) + read(i + 1, j) * a) * (1 - b) + (read(i, j + 1) * (1 - a) + read(i + 1, j + 1) * a) * b);
      }
    }
    for (let i = 0; i < sum.length; i++) data[i * 4 + part] = Math.max(0, Math.min(255, (sum[i] - 0.5) * 1.7 * 255 + 128));
  }
  const made = new THREE.DataTexture(data, size, size);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = made.minFilter = THREE.LinearFilter;
  made.needsUpdate = true;
  return made;
};

const FILM = /* glsl */`
  uniform sampler2D art, noise; uniform vec3 tint; uniform float time, wake, dive;
  varying vec3 at; varying vec3 from; varying float far;
  ${EDGE}${HAZE}
  // Sparks hanging at their own depth behind the film.
  float sparks(vec2 p, float size) {
    vec2 cell = floor(p / size), spot = fract(p / size) - .5;
    vec4 roll = texture2D(noise, (cell * 7. + 3.5) / 128.);
    float on = step(.62, roll.r), beat = .55 + .45 * sin(time * (1. + roll.g * 2.) + roll.b * 40.);
    return on * beat * smoothstep(.09, .0, length(spot - (roll.gb - .5) * .7));
  }
  void main() {
    vec2 p = at.xy, mid = vec2(0., 1.36), q = p - mid;
    float d = min(edge(p), 0.), r = length(q * vec2(1., .84)), turn = atan(q.y, q.x) / 6.2832;
    float drift = time * .035;
    vec3 a = texture2D(noise, p * .16 + vec2(drift, -drift * 1.7)).rgb;
    vec3 b = texture2D(noise, p * .37 + a.xy * .3 - vec2(drift * 1.3, drift)).rgb;
    vec2 bend = (b.xy - .5) * .34 + (a.yz - .5) * .3;
    // Rings run out from where somebody steps in.
    float wave = sin(r * 15. - time * 3.2) * .02 * wake + sin(r * 24. - dive * 26.) * .22 * dive * (1. - dive * .5);
    vec2 out_ = q / max(length(q), .05);
    vec3 ray = normalize(at - from);
    float slope = 1. / max(-ray.z, .22);
    vec2 look = ray.xy * slope;
    float lens = smoothstep(-.62, 0., d);
    vec2 push = bend * (.25 + lens * 1.6) + out_ * (wave - lens * .55);
    // A picture of its own size far behind the film, folded over at its ends so there is always a world to see.
    vec2 uv = (p + look * 2.8 + push - vec2(0., 1.45)) / vec2(7.6, 4.28) + .5;
    vec3 world = texture2D(art, 1. - abs(mod(uv, 2.) - 1.)).rgb;
    vec3 deep = tint * tint * (.6 + .4 * tint);
    // Air between the film and the world.
    world = mix(world, deep, .06 + .1 * a.b) * (.62 + .5 * smoothstep(1.5, .2, r));
    float arm = texture2D(noise, vec2(turn * 2. + r * .55 - time * .05, r * .42 - time * .11)).g;
    float vein = texture2D(noise, vec2(turn * 3. - r * .4 + time * .03, r * .9 - time * .2 + a.r * .3)).r;
    float swirl = smoothstep(.42, .95, arm * .62 + vein * .5);
    float rim = exp(d * 5.5), hot = exp(d * 26.);
    float threads = pow(max(1. - abs(vein * 2. - 1.), 0.), 16.) * smoothstep(-.95, -.15, d);
    float energy = rim * (.22 + swirl * 1.5) + threads * (.1 + rim * .8) + swirl * swirl * .1 + max(wave, 0.) * 1.8;
    float light = .9 + wake * .35 + dive * 1.6;
    vec3 color = world * (1. - rim * .8) + mix(deep, tint, clamp(energy, 0., 1.)) * energy * light;
    color += (tint * .7 + .3) * (hot * (.45 + swirl * .8) + dive * dive * .7);
    color += mix(tint, vec3(1.), .55) * (sparks(p + look * .7 - vec2(0., time * .06), .34) + .7 * sparks(p + look * 1.9 - vec2(time * .03, time * .1), .62));
    gl_FragColor = vec4(mix(vec3(.003, .004, .009), color, haze(far)), 1.);
    #include <colorspace_fragment>
  }
`;

const HALO = /* glsl */`
  uniform sampler2D noise; uniform vec3 tint; uniform float time, wake, dive, glow;
  varying vec3 at; varying vec3 from; varying float far;
  ${EDGE}${HAZE}
  void main() {
    float e = edge(at.xy), d = max(e, 0.);
    vec2 q = at.xy - vec2(0., 1.3);
    float turn = atan(q.y, q.x) / 6.2832, flow = texture2D(noise, vec2(turn * 3., d * .22 - time * .07)).r;
    float light = exp(-d * 3.1) * (.3 + flow * .55) + exp(-d * 1.25) * .1;
    light *= smoothstep(-.03, .06, e) * smoothstep(1.7, .7, d) * (.72 + wake * .35 + dive * .8) * haze(far) * glow;
    gl_FragColor = vec4(tint * light, 1.);
    #include <colorspace_fragment>
  }
`;

const FRAME_V = /* glsl */`
  varying vec3 at; varying vec3 facing; varying float far;
  void main() {
    at = position; facing = normal;
    vec4 seen = modelViewMatrix * vec4(position, 1.);
    far = -seen.z;
    gl_Position = projectionMatrix * seen;
  }
`;
const FRAME = /* glsl */`
  uniform sampler2D noise; uniform vec3 tint; uniform float time, wake, dive;
  varying vec3 at; varying vec3 facing; varying float far;
  ${EDGE}${HAZE}
  void main() {
    vec3 n = normalize(facing);
    float d = edge(at.xy), up = at.y - ${SPRING.toFixed(3)};
    vec2 out_ = up > 0. ? normalize(vec2(at.x, up)) : vec2(sign(at.x), 0.);
    // Metres along the arch.
    float along = up > 0. ? ${SPRING.toFixed(3)} + (1.5708 - abs(atan(at.x, up))) * ${(HALF + 0.15).toFixed(3)} : at.y;
    float grain = texture2D(noise, vec2(along * .5, d * 1.4 + at.z)).r * .5 + texture2D(noise, at.xy * 1.9).g * .5;
    float inward = max(-dot(n.xy, out_), 0.), front = max(n.z, 0.), sky = max(n.y, 0.);
    float key = max(dot(n, normalize(vec3(-.45, .75, .6))), 0.);
    vec3 base = mix(vec3(.006, .0065, .009), vec3(.034, .035, .044), grain * grain * 1.3);
    vec3 color = base * (.35 + key * 1.5 + sky * .7);
    float pulse = .72 + .28 * sin(along * 3.4 - time * 2.4) * (.5 + wake * .5);
    color += tint * inward * (.55 + .3 * grain) * exp(-max(at.z, 0.) * 1.6);
    color += tint * front * exp(-d * 9.) * .22;
    // An edge that catches the light.
    float bevel = 1. - max(max(abs(n.z), abs(dot(n.xy, out_))), 0.);
    color += (tint * .5 + .12) * smoothstep(.12, .3, bevel) * .3;
    // The seam of light between the two rings, with light running up it.
    float seam = smoothstep(.026, .006, abs(d - .115)) * front;
    color += mix(tint, vec3(1.), .35) * seam * 1.4 * pulse * (.8 + wake * .3 + dive);
    gl_FragColor = vec4(mix(vec3(.003, .004, .009), color, haze(far)), 1.);
    #include <colorspace_fragment>
  }
`;

/** Our icon in polished metal. The edge is cut fresh for every pixel, so it stays sharp at any size. */
const CHROME = /* glsl */`
  uniform sampler2D mark;
  // What polished metal sees: a dark floor, a hard horizon, a bright sky.
  float metal(float up) {
    float sky = mix(1., .42, smoothstep(.08, .8, up)), ground = mix(.13, .7, smoothstep(-.05, -.75, up));
    return mix(ground, sky, smoothstep(-.09, .09, up));
  }
  // How far the metal rounds off towards its edge, eased between the few dots that small copy has.
  float swell(vec2 uv) {
    const vec2 o = vec2(.5, -.5) / 64.;
    return (textureLod(mark, uv + o.xx, 4.).a + textureLod(mark, uv + o.xy, 4.).a + textureLod(mark, uv + o.yx, 4.).a + textureLod(mark, uv + o.yy, 4.).a) * .25;
  }
  vec4 icon(vec2 uv) {
    float ink = texture2D(mark, uv).a, soft = clamp(fwidth(ink) * .7, .02, .5);
    vec2 inside = step(vec2(0.), uv) * step(uv, vec2(1.));
    float cover = smoothstep(.5 - soft, .5 + soft, ink) * inside.x * inside.y;
    const float reach = .02;
    vec2 slope = vec2(swell(uv + vec2(reach, 0.)) - swell(uv - vec2(reach, 0.)), swell(uv + vec2(0., reach)) - swell(uv - vec2(0., reach)));
    float up = -slope.y * .55 + slope.x * .3 + (uv.y - .5) * 1.1 + (uv.x - .5) * .25 + sin(uv.x * 4. + time * .5) * .06;
    float shine = metal(up) + .3 * max(0., dot(-slope, vec2(-.5, .8)));
    float sweep = fract(time * .16) * 3. - 1.;
    shine += .55 * smoothstep(.09, 0., abs(uv.x * .8 + uv.y * .45 - sweep));
    return vec4(vec3(.96, .98, 1.02) * shine, cover);
  }
`;
/** Metres: how tall the icon stands in the doorway, and the height of its middle. */
export const ICON = { tall: 1.3, middle: 1.36 };

// Home stands in the open. Draw the sky and its luminous boundary on one surface.
const HOME_FILM = /* glsl */`
  uniform sampler2D art, noise; uniform vec3 tint; uniform float time, wake, dive, shown;
  varying vec3 at; varying float far;
  ${EDGE}${HAZE}${CHROME}
  void main() {
    vec2 p = at.xy;
    float d = edge(p), width = clamp(fwidth(d), .001, .025);
    float core = 1. - smoothstep(.009, .021 + width, abs(d));
    float glow = exp(-abs(d) * 7.);
    vec2 drift = vec2(time * .012, -time * .026);
    vec2 cloud = texture2D(noise, p * .22 + drift).rg;
    float veil = texture2D(noise, p * .48 + cloud * .36 + drift.yx).b;
    // Keep the icon steady and let the colour drift in from the sides.
    vec2 uv = (p - vec2(0., 1.31)) / vec2(4.8, 2.7) + .5;
    vec3 sky = texture2D(art, clamp(uv, .001, .999)).rgb;
    float air = smoothstep(-.86, 0., d) * smoothstep(.23, .86, cloud.r * .5 + veil * .5);
    float light = .85 + wake * .4 + dive * 1.3;
    vec3 mist = mix(vec3(.2, .21, .24), tint, cloud.g);
    // A soft current rises along the arch even in a quiet patch of cloud.
    // Fade it out before it reaches the centre of the opening.
    float flow = p.y * 6. - time * 2.2 + p.x * 2.8 + veil * 2.;
    float ripple = .5 + .32 * sin(flow) + .18 * sin(flow * 1.7 + cloud.g);
    float edgeLight = smoothstep(-.72, -.27, d) * (.04 + .14 * ripple);
    vec3 color = sky + mist * (.27 * air + glow * (.42 + air) + edgeLight) * light;
    // Liquid metal running round the inside of the arch.
    float flowing = metal((cloud.r + veil - 1.) * .8 + sin(p.y * 2.4 - time * .5 + cloud.g * 2.5) * .5);
    color += tint * flowing * flowing * .22 * smoothstep(-.8, -.05, d) * light;
    color += mix(tint, vec3(1.), .8) * (1.3 * core + dive * dive * .6);
    vec4 logo = icon((p - vec2(0., ${ICON.middle})) / ${ICON.tall} + .5);
    color = mix(color, logo.rgb, logo.a * shown);
    gl_FragColor = vec4(mix(vec3(.003, .004, .009), color, haze(far)), 1. - smoothstep(.025, .11, d));
    #include <colorspace_fragment>
  }
`;

const MOTES_V = /* glsl */`
  attribute vec4 roll; uniform float time, wake, dive, tall; varying float lit;
  void main() {
    float age = fract(roll.x + time * (.07 + roll.y * .08)), side = roll.z * 2. - 1.;
    // Up off the sill and out into the street, pulled back in when somebody goes through.
    vec3 p = vec3(side * (.95 + age * .5) + sin(time * .8 + roll.w * 30.) * .12, roll.w * 2.1 + age * 1.1, .12 + age * (1.1 + roll.y * 1.9));
    p = mix(p, vec3(0., 1.4, -.2), dive * .8);
    vec4 seen = modelViewMatrix * vec4(p, 1.);
    lit = sin(age * 3.1416) * (.4 + roll.y * .6) * (.55 + wake * .6) * smoothstep(34., 20., -seen.z);
    gl_PointSize = clamp(tall * (.045 + roll.y * .05) / max(-seen.z, .4), 1., 26.);
    gl_Position = projectionMatrix * seen;
  }
`;
const MOTES = /* glsl */`
  uniform vec3 tint; varying float lit;
  void main() {
    float d = length(gl_PointCoord - .5), core = smoothstep(.5, .0, d);
    gl_FragColor = vec4(mix(tint, vec3(1.), core * .5) * core * core * lit, 1.);
    #include <colorspace_fragment>
  }
`;

/** Through the film: light rushes past, and the game's world grows out of the middle until it is all there is. */
const RUSH = /* glsl */`
  uniform sampler2D art, noise; uniform vec3 tint; uniform float t, ratio; varying vec2 uv_;
  void main() {
    vec2 p = (uv_ - .5) * vec2(max(ratio, 1.), max(1. / ratio, 1.));
    float r = length(p) + 1e-4, turn = atan(p.y, p.x) / 6.2832, deep = .16 / r;
    float swing = turn + t * .16 + deep * .16;
    float lines = texture2D(noise, vec2(swing * 6., deep * .8 + t * 1.5)).r, fine = texture2D(noise, vec2(swing * 17., deep * .45 + t * 2.3)).g;
    float streak = pow(smoothstep(.4, .95, lines), 2.) * .6 + pow(smoothstep(.55, 1., fine), 2.) * 1.2;
    vec3 deepest = tint * tint * (.6 + .4 * tint);
    vec3 tunnel = deepest * (.1 + streak * smoothstep(.04, .8, r)) + tint * streak * streak * .35 * smoothstep(.1, 1., r) + mix(tint, vec3(1.), .7) * (pow(streak, 4.) * .1 * smoothstep(.1, .8, r) + exp(-r * 8.) * .5);
    float open = smoothstep(.08, .95, t), grown = mix(.12, 1.5, open * open);
    float hole = smoothstep(grown, grown * .62, r + (lines - .5) * .16 * (1. - open));
    // The picture covers the screen the way the page lays it out when the street is gone.
    vec2 cover = ratio > 16. / 9. ? vec2(1., 16. / 9. / ratio) : vec2(ratio / (16. / 9.), 1.);
    vec2 pull = (uv_ - .5) * cover / mix(.3, 1., open);
    vec3 world = vec3(0.);
    for (int i = 0; i < 6; i++) world += texture2D(art, clamp(.5 + pull * (1. - float(i) * .05 * (1. - open)), 0., 1.)).rgb / 6.;
    float ring = smoothstep(.22, 0., abs(r - grown * .82)) * (1. - open);
    vec3 color = mix(tunnel, world, hole) + mix(tint, vec3(1.), .5) * ring * .6;
    color += mix(tint, vec3(1.), .6) * .25 * smoothstep(.2, 0., t);
    gl_FragColor = vec4(color, smoothstep(0., .14, t));
    #include <colorspace_fragment>
  }
`;

/** Home: the same rush in silver. The icon flies on from the doorway to the middle of the screen, never blurred. */
const HOME_RUSH = /* glsl */`
  uniform sampler2D noise; uniform vec3 tint, begin; uniform float t, ratio, time; varying vec2 uv_;
  ${CHROME}
  void main() {
    vec2 p = (uv_ - .5) * vec2(max(ratio, 1.), max(1. / ratio, 1.));
    float r = length(p) + 1e-4, turn = atan(p.y, p.x) / 6.2832, deep = .16 / r;
    float swing = turn + t * .16 + deep * .16;
    float lines = texture2D(noise, vec2(swing * 6., deep * .8 + t * 1.5)).r, fine = texture2D(noise, vec2(swing * 17., deep * .45 + t * 2.3)).g;
    float streak = pow(smoothstep(.4, .95, lines), 2.) * .6 + pow(smoothstep(.55, 1., fine), 2.) * 1.2;
    vec3 tunnel = tint * (.03 + streak * .5 * smoothstep(.04, .8, r) + streak * streak * .4 * smoothstep(.1, 1., r)) + exp(-r * 8.) * .35;
    float open = smoothstep(.08, .95, t), grown = mix(.12, 1.5, open * open);
    float hole = smoothstep(grown, grown * .62, r + (lines - .5) * .16 * (1. - open));
    // A still night in brushed silver, worked out here so nothing is stretched.
    float low = length((p - vec2(0., -.46)) * vec2(.62, 1.));
    vec3 world = tint * (.012 + .14 * exp(-low * low * 9.) + .04 * exp(-low * 2.4));
    vec2 cell = floor(p * 26.), spot = fract(p * 26.) - .5;
    vec3 roll = fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
    world += step(.72, roll.z) * smoothstep(.06, .015, length(spot - (roll.xy - .5) * .8)) * (.1 + pow(fract(roll.z * 91.), 3.) * .8);
    float ring = smoothstep(.22, 0., abs(r - grown * .82)) * (1. - open);
    vec3 color = mix(tunnel, world, hole) + mix(tint, vec3(1.), .5) * ring * .6;
    color += .2 * smoothstep(.2, 0., t);
    float settle = 1. - pow(1. - clamp(t / .7, 0., 1.), 3.);
    vec3 place = mix(begin, vec3(0., 0., .34), settle);
    vec4 logo = icon((p - place.xy) / place.z + .5);
    color = mix(color, logo.rgb, logo.a);
    gl_FragColor = vec4(color, max(smoothstep(0., .14, t), logo.a));
    #include <colorspace_fragment>
  }
`;

export interface Portal {
  /** Its parts that the wet ground does not repeat. */
  group: THREE.Group;
  tint: (r: number, g: number, b: number) => void;
  /** 0 to 1: how awake it is, with somebody near. */
  wake: { value: number };
  dive: { value: number };
  /** Whether the icon still stands in the doorway of the way home. */
  shown: { value: number };
  colour: THREE.Color;
}

/** Everything the portals of one street share. */
export function portals(keep: <T extends { dispose: () => void }>(thing: T) => T) {
  const time = { value: 0 }, tall = { value: 800 }, mark = { value: null as THREE.Texture | null }, noise = { value: keep(clouds()) };
  const film = keep(new THREE.ShapeGeometry(arch(0.12) as THREE.Shape, 28));
  const REVEAL = 0.34, reveal = keep(ring(0.09, 0.125, REVEAL, 0));
  const around = keep(new THREE.PlaneGeometry(ARCH.width + 3.4, ARCH.height + 1.8));
  around.translate(0, ARCH.height / 2 + 0.9, 0);
  const jamb = keep(new THREE.ShapeGeometry(arch(ARCH.rim) as THREE.Shape, 28));
  const dust = keep(new THREE.BufferGeometry());
  let seed = 991;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  dust.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(48 * 3), 3));
  dust.setAttribute('roll', new THREE.Float32BufferAttribute(Float32Array.from({ length: 48 * 4 }, next), 4));
  dust.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, 1.4), 3.4);
  const black = keep(new THREE.MeshBasicMaterial({ color: '#050507' }));
  const adding = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

  /** `carry` is how many times further than a machine's it can be seen. Home has no surrounding wall. */
  const raise = (art: THREE.Texture, carry = 1, home = false): Portal => {
    const tint = { value: new THREE.Color() }, wake = { value: 0 }, dive = { value: 0 }, shown = { value: 1 };
    const uniforms = { art: { value: art }, noise, mark, shown, tint, time, wake, dive, tall, carry: { value: carry }, /** Light thrown around the doorway: little at home, where its metal should show. */ glow: { value: home ? .3 : 1 } };
    const made = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => keep(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, ...more }));
    // How far the light lies back in the wall. The town hall has a door of its own around it.
    const deep = carry > 1 ? 0.1 : REVEAL, group = new THREE.Group();
    const add = (thing: THREE.Object3D, z: number, floor = false) => { thing.position.z = z; thing.userData.floor = floor; group.add(thing); };
    if (home) {
      add(new THREE.Mesh(film, made(SEEN, HOME_FILM, { transparent: true })), 0);
    } else {
      add(new THREE.Mesh(jamb, black), -deep - 0.1);
      add(new THREE.Mesh(film, made(SEEN, FILM)), -deep);
      if (carry === 1) add(new THREE.Mesh(reveal, made(FRAME_V, FRAME)), 0.008 - REVEAL);
    }
    add(new THREE.Mesh(around, made(SEEN, HALO, adding)), 0.08);
    add(new THREE.Points(dust, made(MOTES_V, MOTES, adding)), 0, true);
    return { group, wake, dive, shown, colour: tint.value, tint: (r, g, b) => { tint.value.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); } };
  };

  const going = { art: { value: null as THREE.Texture | null }, noise, tint: { value: new THREE.Color() }, t: { value: 0 }, ratio: { value: 1 }, time, mark, /** Where the icon is as you step in: middle, then height. */ begin: { value: new THREE.Vector3(0, 0, 0.5) } };
  const cover = keep(new THREE.PlaneGeometry(2, 2));
  const [sheet, homeSheet] = [RUSH, HOME_RUSH].map((fragmentShader) => {
    const mesh = new THREE.Mesh(cover, keep(new THREE.ShaderMaterial({
      uniforms: going, transparent: true, depthTest: false, depthWrite: false, fragmentShader,
      vertexShader: 'varying vec2 uv_; void main() { uv_ = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    })));
    mesh.frustumCulled = false;
    return mesh;
  });
  // In a group of its own: three sorts by the group's order first, and the street is a group.
  const rush = new THREE.Group();
  rush.add(sheet, homeSheet);
  rush.renderOrder = 10;
  rush.visible = false;
  const goHome = (home: boolean) => { sheet.visible = !home; homeSheet.visible = home; };
  return { raise, time, tall, rush, going, mark, goHome };
}

/** Holds the last picture of the street over the page that opens, and lets it go. */
export function carry(picture: HTMLCanvasElement, home = false) {
  const copy = document.createElement('canvas');
  copy.width = picture.width;
  copy.height = picture.height;
  copy.getContext('2d')?.drawImage(picture, 0, 0);
  copy.setAttribute('aria-hidden', 'true');
  copy.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:9999;pointer-events:none';
  document.body.append(copy);
  // Until the game's page has taken the street's place, however long its code takes to arrive.
  const since = performance.now();
  const look = () => {
    const street = document.querySelector<HTMLElement>('[data-arcade-street]');
    // Home was ready behind the street, so it is there before the street has cleared itself away.
    const shown = home && document.querySelector('[data-cached-page="home"][data-page-visible]');
    // A game's loading screen hides the change of page by itself.
    const covered = !home && document.querySelector('[data-game-curtain]');
    if (street && !shown && !covered && performance.now() - since < 3000) { requestAnimationFrame(look); return; }
    if (street && shown) street.style.display = 'none';
    const duration = shown ? 380 : 650, delay = shown ? 0 : 120;
    copy.animate?.([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: home ? 'none' : 'scale(1.06)' }], { duration, delay, easing: 'ease-out', fill: 'both' });
    setTimeout(() => copy.remove(), duration + delay + 30);
  };
  look();
}
