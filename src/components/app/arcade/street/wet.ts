/** The wet street: big dark slabs that smear the lights into long broken columns, and puddles lying between them. */
import * as THREE from 'three';

type Keep = <T extends { dispose: () => void }>(thing: T) => T;

/** Metres before the slabs repeat: four along, eight deep, so the bond still meets at the seam. */
const ACROSS = 10, DEEP = 12.8;

/** Light on the ground from a lamp to where it ends, this many metres wide. */
export interface Beam { at: THREE.Vector3; to: THREE.Vector3; wide: number; colour: THREE.Color }

/** Between four neighbours, meeting itself at the seams. */
const ease = (t: number) => t * t * (3 - 2 * t);
const edge = (from: number, to: number, x: number) => ease(Math.min(1, Math.max(0, (x - from) / (to - from))));
const soft = (from: Float32Array, wide: number, tall: number, u: number, v: number) => {
  const x = u * wide, y = v * tall, left = Math.floor(x), top = Math.floor(y), a = ease(x - left), b = ease(y - top);
  const up = (top % tall) * wide, down = ((top + 1) % tall) * wide, l = left % wide, r = (left + 1) % wide;
  return (from[up + l] * (1 - a) + from[up + r] * a) * (1 - b) + (from[down + l] * (1 - a) + from[down + r] * a) * b;
};
const tiled = (keep: Keep, data: Uint8Array, width: number, height: number, sharp: number) => {
  const made = keep(new THREE.DataTexture(data, width, height));
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = sharp;
  made.needsUpdate = true;
  return made;
};

/**
 * Drawn once into textures, so the card can blend what is too fine to show far away: anything worked out
 * per dot flickers when you walk. Slabs: the stone between its joints, how it tips the light up and across,
 * and its own shade. Pools: where the water lies.
 */
function paving(keep: Keep, sharp: number) {
  let seed = 7331;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647, few = (length: number) => Float32Array.from({ length }, next);
  const width = 512, height = 1024, slabs = new Uint8Array(width * height * 4);
  const tones = few(4 * 8), tips = few(4 * 8), waves = few(28 * 72), slants = few(48 * 64), grains = few(150 * 300);
  for (let y = 0; y < height; y++) {
    const v = y / height, row = Math.floor(v * 8), deep = v * 8 - row;
    for (let x = 0; x < width; x++) {
      const u = x / width, along = u * 4 + (row % 2) * 0.5, col = Math.floor(along), off = along - col, one = row * 4 + col % 4;
      const wave = soft(waves, 28, 72, u, v), grain = soft(grains, 150, 300, u, v), at = (y * width + x) * 4;
      slabs[at] = edge(0.004, 0.02, Math.min(off, 1 - off)) * edge(0.006, 0.03, Math.min(deep, 1 - deep)) * 255;
      slabs[at + 1] = (0.5 + 0.34 * (wave - 0.5) + 0.56 * (grain - 0.5) + 0.2 * (tips[one] - 0.5)) * 255;
      slabs[at + 2] = soft(slants, 48, 64, u, v) * 255;
      slabs[at + 3] = tones[one] * 255;
    }
  }
  // The grit of the stone, up close: how high it stands, and how it tips the light sideways.
  const fine = 512, specks = few(fine * fine), lumps = few(128 * 128), grit = new Uint8Array(fine * fine * 4), high = new Float32Array(fine * fine);
  const beside = (x: number, y: number) => (y & 511) * fine + (x & 511);
  for (let y = 0; y < fine; y++) for (let x = 0; x < fine; x++) {
    high[y * fine + x] = specks[beside(x, y)] * 0.3 + (specks[beside(x + 1, y)] + specks[beside(x, y + 1)] + specks[beside(x + 1, y + 1)]) * 0.1 + soft(lumps, 128, 128, x / fine, y / fine) * 0.32 + 0.04;
  }
  for (let y = 0; y < fine; y++) for (let x = 0; x < fine; x++) {
    const at = y * fine + x;
    grit[at * 4] = high[at] * 255;
    grit[at * 4 + 1] = (0.5 + (high[beside(x, y + 2)] - high[beside(x, y - 2)]) * 0.7) * 255;
    grit[at * 4 + 2] = (0.5 + (high[beside(x + 2, y)] - high[beside(x - 2, y)]) * 0.7) * 255;
  }
  const size = 128, pools = new Uint8Array(size * size * 4), layers = [6, 13, 27].map((cells) => [cells, few(cells * cells)] as const);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [low, mid, high] = layers.map(([cells, from]) => soft(from, cells, cells, x / size, y / size));
    pools[(y * size + x) * 4] = (low * 0.58 + mid * 0.29 + high * 0.13) * 255;
  }
  return { grit: { value: tiled(keep, grit, fine, fine, sharp) }, slabs: { value: tiled(keep, slabs, width, height, sharp) }, pools: { value: tiled(keep, pools, size, size, sharp) } };
}

const LAID = /* glsl */`
  uniform sampler2D slabs, pools, grit;
  /** Shade of one slab, its broad waves and slant, and in r the stone between the joints. */
  vec4 slab(vec2 at) {
    vec4 stone = texture2D(slabs, at / vec2(${ACROSS.toFixed(1)}, ${DEEP.toFixed(1)}));
    // Joints are worked out, so they stay thin and sharp at your feet, and as wide as a dot far away.
    vec2 cell = at / vec2(${(ACROSS / 4).toFixed(2)}, ${(DEEP / 8).toFixed(2)});
    cell.x += mod(floor(cell.y), 2.) * .5;
    vec2 off = (.5 - abs(fract(cell) - .5)) * vec2(${(ACROSS / 4).toFixed(2)}, ${(DEEP / 8).toFixed(2)}), dot = max(fwidth(at), .0005);
    vec2 line = smoothstep(vec2(.012), vec2(.012) + dot * 1.4 + .012, off);
    stone.r = mix(1., line.x, min(1., .03 / dot.x)) * mix(1., line.y, min(1., .03 / dot.y));
    return stone;
  }
  /** The grit twice over, turned, so it never shows where it repeats. */
  vec4 grains(vec2 at) {
    vec2 dot = fwidth(at);
    // In w how far the grit is too fine to be told apart: there it counts as even, or it would sparkle when you walk.
    return vec4(texture2D(grit, at / 1.13).rgb * .55 + texture2D(grit, vec2(at.x * .8 - at.y * .6, at.x * .6 + at.y * .8) / 2.1).rgb * .45, smoothstep(.03, .11, max(dot.x, dot.y)));
  }
  /** How brightly the stone answers: hard little glints where the grit faces the light. */
  float glint(vec4 grain, float broad) {
    float lit = smoothstep(.4, .82, grain.r + (broad - .5) * .5);
    return mix(.05 + 3.4 * lit * sqrt(lit), .12 + .9 * smoothstep(.25, .75, broad), grain.w * .8);
  }
  /** 0 on stone, 1 in a puddle. The film of water ends at once, the way water does. */
  float puddle(vec2 at, float grain) {
    float low = texture2D(pools, at / vec2(17., 11.)).r * .7 + texture2D(pools, at.yx / vec2(5.3, 7.9) + .37).r * .3;
    return smoothstep(.597, .609, low + (grain - .5) * .07);
  }
`;

const SHEET = 'varying vec2 spot; void main() { spot = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Light on rough wet stone runs towards you, so what is higher up the picture reaches further down it. */
const SMEAR = /* glsl */`
  uniform sampler2D from; uniform vec2 reach; uniform float first; varying vec2 spot;
  void main() {
    vec3 sum = vec3(0.); float all = 0.;
    for (int i = 0; i < 16; i++) {
      float t = (float(i) + .5) / 16., y = spot.y + mix(-reach.x, reach.y, t), side = t * (reach.x + reach.y) - reach.x;
      vec3 seen = texture2D(from, vec2(spot.x, y)).rgb;
      seen = first > .5 ? pow(seen, vec3(2.2)) : seen * seen;
      float strong = max(seen.r, max(seen.g, seen.b));
      float weight = exp(-max(side / reach.y, -side / reach.x) * 1.5) * step(y, 1.);
      // Only what shines reaches far over stone: lamps, windows and portals, not the walls they stand in.
      sum += seen * weight * mix(1., .05 + 2.5 * smoothstep(.22, .8, strong), first); all += weight;
    }
    gl_FragColor = vec4(sqrt(sum / max(all, .001)), 1.);
  }
`;

export function wetStreet(renderer: THREE.WebGLRenderer, keep: Keep, sharp: number, fog: THREE.Fog) {
  const laid = paving(keep, sharp);
  /** What stands on the street, upside down. It is drawn first, small, and the ground reads it from there. */
  const under = new THREE.Scene();
  under.background = new THREE.Color('#020309');
  under.fog = fog;
  const clear = { value: keep(new THREE.FramebufferTexture(2, 2)) as THREE.Texture }, wetness = { value: 1 }, dots = { value: new THREE.Vector2(2, 2) };
  const plain = { depthBuffer: false, generateMipmaps: false };
  const near = keep(new THREE.WebGLRenderTarget(2, 2, plain)), far = keep(new THREE.WebGLRenderTarget(2, 2, plain));
  const smear = (from: { value: THREE.Texture }, down: number, up: number, first: number) => keep(new THREE.ShaderMaterial({
    uniforms: { from, reach: { value: new THREE.Vector2(down, up) }, first: { value: first } }, vertexShader: SHEET, fragmentShader: SMEAR, depthTest: false, depthWrite: false,
  }));
  const short = smear(clear, 0.014, 0.022, 1), long = smear({ value: near.texture }, 0.06, 0.27, 0);
  const sheet = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), short), flat = new THREE.Scene(), front = new THREE.Camera();
  sheet.frustumCulled = false;
  flat.add(sheet);

  const look = keep(new THREE.ShaderMaterial({
    uniforms: { ...laid, calm: { value: near.texture }, smeared: { value: far.texture }, dots, wetness },
    vertexShader: /* glsl */`
      varying vec3 at;
      void main() { vec4 here = modelMatrix * vec4(position, 1.); at = here.xyz; gl_Position = projectionMatrix * viewMatrix * here; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D calm, smeared; uniform vec2 dots; uniform float wetness; varying vec3 at;
      ${LAID}
      void main() {
        vec2 screen = gl_FragCoord.xy / dots;
        float away = distance(cameraPosition, at), close = 1. / (1. + away * .045);
        vec4 stone = slab(at.xz);
        vec4 grain = grains(at.xz);
        float even = 1. - grain.w * .8, tip = (stone.g - .5) * .5 + (grain.g - .5) * even, slant = (stone.b - .5) * .4 + (grain.b - .5) * even, pool = puddle(at.xz, grain.r);
        // Each grain of the stone looks a little up or down the column of light, so the column breaks into glints.
        vec3 wide = texture2D(smeared, screen + vec2(slant * .02, tip * .2) * close).rgb;
        vec3 still = texture2D(calm, screen + vec2(stone.b - .5, stone.g - .5) * vec2(.003, .01) * close).rgb;
        wide *= wide;
        // Lamplight in wet stone is amber.
        wide.g *= 1. - .2 * clamp((wide.r - wide.b) * 5., 0., 1.);
        still *= still;
        vec3 rough = wide * glint(grain, stone.g) * 1.3 * (.55 + stone.a * .6) * mix(.05, 1., stone.r);
        // Water is black with the lights standing in it, and never clear enough to read.
        vec3 water = wide * .55 + still * .3;
        vec3 base = mix(vec3(.0058, .0062, .0092) * (.5 + stone.a * .8) * (.25 + grain.r * 1.5), vec3(.0008, .001, .002), pool) * mix(.15, 1., max(stone.r, pool));
        // The rim of a puddle catches what is around it.
        float rim = pool * (1. - pool) * 4.;
        vec3 color = base + (mix(rough, water, pool) + wide * rim * .9) * wetness;
        gl_FragColor = vec4(mix(color, vec3(.0021, .003, .0088), smoothstep(70., 230., away)), 1.);
        #include <colorspace_fragment>
      }`,
  }));

  const size = new THREE.Vector2();
  const fit = () => {
    renderer.getDrawingBufferSize(dots.value);
    const width = Math.max(2, Math.floor(dots.value.x / 2)), height = Math.max(2, Math.floor(dots.value.y / 2));
    if (size.x === width && size.y === height) return;
    size.set(width, height);
    clear.value.dispose();
    const made = keep(new THREE.FramebufferTexture(width, height));
    made.minFilter = made.magFilter = THREE.LinearFilter;
    clear.value = made;
    near.setSize(width, Math.ceil(height / 2));
    far.setSize(width, Math.ceil(height / 4));
  };
  /** Before the street itself. The canvas is borrowed, so no program is needed twice. */
  const reflect = (camera: THREE.Camera) => {
    if (!wetness.value) return;
    const ratio = renderer.getPixelRatio();
    renderer.setViewport(0, 0, size.x / ratio, size.y / ratio);
    renderer.setScissor(0, 0, size.x / ratio, size.y / ratio);
    renderer.setScissorTest(true);
    renderer.render(under, camera);
    renderer.copyFramebufferToTexture(clear.value as THREE.FramebufferTexture);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, dots.value.x / ratio, dots.value.y / ratio);
    for (const [made, into] of [[short, near], [long, far]] as const) {
      sheet.material = made;
      renderer.setRenderTarget(into);
      renderer.render(flat, front);
    }
    renderer.setRenderTarget(null);
  };

  /** Light lying on the stones. It keeps its place on the ground, wherever you walk. */
  const beams = (lamps: Beam[]) => {
    const beam = keep(new THREE.ShaderMaterial({
      uniforms: laid, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: /* glsl */`
        varying vec2 paving, strip; varying vec3 hue; varying float metres;
        void main() {
          strip = vec2(position.x * 2., uv.y);
          vec4 here = instanceMatrix * vec4(position.x, 0., uv.y, 1.);
          paving = here.xz; metres = length(instanceMatrix[2].xz);
          // Lamps look deeper in water than in the air.
          float grey = dot(instanceColor, vec3(.3, .59, .11));
          hue = max(vec3(0.), mix(vec3(grey), instanceColor, 1.7));
          gl_Position = projectionMatrix * viewMatrix * here;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 paving, strip; varying vec3 hue; varying float metres;
        ${LAID}
        void main() {
          vec4 stone = slab(paving);
          vec4 grain = grains(paving);
          float pool = puddle(paving, grain.r);
          float x = abs(strip.x + (stone.b - .5) * .25 + (grain.b - .5) * .3), beam = exp(-x * x * 7.) + .22 * exp(-x * 2.9);
          // Nothing left at the sides of the strip, or its edge would show on the stones.
          float light = mix(glint(grain, stone.g) * 1.25 * (.55 + stone.a * .55) * mix(.05, 1., stone.r), .62 * beam * beam, pool) * beam * smoothstep(1., .7, abs(strip.x));
          float along = strip.y * metres;
          light *= smoothstep(0., .6, along) * (.5 + .5 * exp(-along * .03)) * (1. - smoothstep(max(.35, 1. - 30. / metres), 1., strip.y));
          // Brighter is more light, not another colour.
          float most = max(max(hue.r, hue.g), max(hue.b, .001));
          light = 1. - exp(-light * most * 1.25);
          gl_FragColor = vec4(min(hue / most + vec3(.2, .42, .06) * light * light, 1.), light);
          #include <colorspace_fragment>
        }`,
    }));
    const plane = keep(new THREE.PlaneGeometry(1, 1)), streaks = keep(new THREE.InstancedMesh(plane, beam, lamps.length));
    const matrix = new THREE.Matrix4(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), run = new THREE.Vector3();
    lamps.forEach(({ at, to, wide, colour }, index) => {
      run.set(to.x - at.x, 0, to.z - at.z);
      side.crossVectors(up, run).normalize().multiplyScalar(wide);
      streaks.setMatrixAt(index, matrix.makeBasis(side, up, run).setPosition(at.x, 0.026, at.z));
      streaks.setColorAt(index, colour);
    });
    streaks.frustumCulled = false;
    streaks.renderOrder = 4;
    return streaks;
  };
  return { under, look, wetness, fit, reflect, beams };
}
