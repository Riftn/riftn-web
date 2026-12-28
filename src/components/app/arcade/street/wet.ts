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
  const size = 128, pools = new Uint8Array(size * size * 4), layers = [6, 13, 27].map((cells) => [cells, few(cells * cells)] as const);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [low, mid, high] = layers.map(([cells, from]) => soft(from, cells, cells, x / size, y / size));
    pools[(y * size + x) * 4] = (low * 0.58 + mid * 0.29 + high * 0.13) * 255;
  }
  return { slabs: { value: tiled(keep, slabs, width, height, sharp) }, pools: { value: tiled(keep, pools, size, size, sharp) } };
}

const LAID = /* glsl */`
  uniform sampler2D slabs, pools;
  vec4 slab(vec2 at) { return texture2D(slabs, at / vec2(${ACROSS.toFixed(1)}, ${DEEP.toFixed(1)}), .9); }
  /** How brightly the stone answers. The coarse grain gives way to a finer one near your feet. */
  float glint(vec2 at, float coarse) {
    float fine = texture2D(slabs, at.yx / vec2(${(DEEP / 5.3).toFixed(3)}, ${(ACROSS / 3.1).toFixed(3)}), 1.2).g;
    float both = coarse * .5 + fine * .5;
    return .1 + 1.4 * smoothstep(.38, .72, both) * smoothstep(.28, .66, coarse);
  }
  /** 0 on stone, 1 in a puddle. The film of water ends at once, the way water does. */
  float puddle(vec2 at, float rough) {
    float low = texture2D(pools, at / vec2(31., 19.)).r * .72 + texture2D(pools, at.yx / vec2(9.7, 14.3) + .37).r * .28;
    return smoothstep(.522, .548, low + (rough - .5) * .05);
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
        float tip = stone.g - .5, slant = stone.b - .5, pool = puddle(at.xz, stone.g);
        // Each bump of the stone looks a little up or down the column of light, so the column breaks into glints.
        vec3 wide = texture2D(smeared, screen + vec2(slant * .016, tip * .15) * close).rgb;
        vec3 still = texture2D(calm, screen + vec2(slant * .006, tip * .016) * close).rgb;
        wide *= wide;
        // Lamplight in wet stone is amber.
        wide.g *= 1. - .2 * clamp((wide.r - wide.b) * 5., 0., 1.);
        still *= still;
        vec3 rough = wide * glint(at.xz, stone.g) * 1.25 * (.5 + stone.a * .7) * mix(.06, 1., stone.r);
        // Water shows more of what stands there, never sharp enough to read, and is black where there are none.
        vec3 water = mix(wide * .8, still * .7, .5);
        vec3 base = mix(vec3(.0052, .0056, .0085) * (.55 + stone.a * .9) * (.75 + stone.g * .5), vec3(.0012, .0014, .0026), pool) * mix(.25, 1., max(stone.r, pool));
        // The rim of a puddle catches what is around it.
        float rim = pool * (1. - pool) * 4.;
        vec3 color = base + (mix(rough, water, pool) + wide * rim * .7) * wetness;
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
    near.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    far.setSize(Math.ceil(width / 2), Math.ceil(height / 3));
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
          float pool = puddle(paving, stone.g);
          float x = abs(strip.x + (stone.b - .5) * .4), beam = exp(-x * x * 7.) + .22 * exp(-x * 2.9);
          // Nothing left at the sides of the strip, or its edge would show on the stones.
          float light = mix((.1 + glint(paving, stone.g) * 1.3) * (.55 + stone.a * .55) * mix(.08, 1., stone.r), .18 + slab(paving * vec2(2.3, .6)).g * .34, pool) * beam * smoothstep(1., .7, abs(strip.x));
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
