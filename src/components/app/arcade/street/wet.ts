/** Light lying on the wet stones, stretched from its lamp towards the eye. */
import * as THREE from 'three';

/** Metres before the stones repeat: eight along, sixteen deep, so the bond still meets at the seam. */
const ACROSS = 10, DEEP = 12.8, BRIGHT = 1.33;

/**
 * How much light each spot of the paving throws back, and how far it bends it. Drawn once into a texture,
 * so the card can blend what is too fine to show far away. The ripples are soft and wider than one step
 * between two frames of walking: anything finer flickers instead of passing by.
 */
export function wetStones() {
  const width = 512, height = 1024, data = new Uint8Array(width * height * 4);
  let seed = 7331;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const few = (length: number) => Float32Array.from({ length }, next);
  const tones = few(8 * 16), ripples = few(24 * 72), grains = few(96 * 200);
  const edge = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
  /** Between four neighbours, meeting itself at the seams. */
  const soft = (from: Float32Array, wide: number, tall: number, u: number, v: number) => {
    const x = u * wide, y = v * tall, left = Math.floor(x), top = Math.floor(y), a = edge(0, 1, x - left), b = edge(0, 1, y - top);
    const at = (dx: number, dy: number) => from[((top + dy) % tall) * wide + (left + dx) % wide];
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
  };
  for (let y = 0; y < height; y++) {
    const v = y / height, down = v * 16, row = Math.floor(down), joint = edge(0.01, 0.05, down - row);
    for (let x = 0; x < width; x++) {
      const u = x / width, along = u * 8 + (row % 2) * 0.5, col = Math.floor(along);
      const tone = tones[row * 8 + col % 8], ripple = soft(ripples, 24, 72, u, v), grain = soft(grains, 96, 200, u, v);
      const at = (y * width + x) * 4;
      data[at] = joint * edge(0.01, 0.04, along - col) * (0.16 + tone * 0.84) * (0.12 + ripple * 0.95 + grain * 0.26) / BRIGHT * 255;
      data[at + 1] = (0.5 + 0.24 * (ripple - 0.5) + 0.22 * (tone - 0.5)) * 255;
      data[at + 3] = 255;
    }
  }
  const made = new THREE.DataTexture(data, width, height);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.needsUpdate = true;
  return made;
}

/** `bright`: strongest right before the lamp and quiet further on. */
export interface Lamp { at: THREE.Vector3; colour: THREE.Color; bright?: boolean }

export function wetLight(keep: <T extends { dispose: () => void }>(thing: T) => T, lamps: Lamp[], paved: THREE.Texture, time: { value: number }) {
  const look = keep(new THREE.ShaderMaterial({
    uniforms: { paved: { value: paved }, time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */`
      varying vec2 paving, strip; varying vec3 hue; varying float metres;
      void main() {
        vec2 source = instanceMatrix[3].xz, ray = cameraPosition.xz - source;
        float reach = max(length(ray), .01);
        vec2 forward = ray / reach, across = vec2(-forward.y, forward.x);
        strip = vec2(position.x * 2., uv.y);
        metres = instanceMatrix[0].x > 1.5 ? strip.y * min(210., reach * .97) : -1.;
        // A lit square: broad at its foot, a single line of light by the time it reaches you.
        float wide = metres < 0. ? 1.35 : 1.35 + 4.2 * exp(-metres * .013);
        paving = source + forward * strip.y * min(210., reach * .97) + across * strip.x * wide;
        // Lamps look deeper in water than in the air.
        float grey = dot(instanceColor, vec3(.3, .59, .11));
        hue = max(vec3(0.), mix(vec3(grey), instanceColor, 1.7));
        gl_Position = projectionMatrix * viewMatrix * vec4(paving.x, .026, paving.y, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D paved; uniform float time; varying vec2 paving, strip; varying vec3 hue; varying float metres;
      void main() {
        vec2 stone = texture2D(paved, paving / vec2(${ACROSS.toFixed(1)}, ${DEEP.toFixed(1)})).rg;
        // A passing ripple shifts the reflection within the wet joints, never the paving itself.
        float ripple = sin(paving.y * 8. + paving.x * 2. + time * 1.65) * stone.r;
        float x = abs(strip.x + stone.g - .5 + ripple * .085), beam = exp(-x * 6.) + .28 * exp(-x * 2.9);
        // Nothing left at the sides of the strip, or its edge would sweep over the stones.
        float light = stone.r * ${BRIGHT} * beam * smoothstep(1., .7, abs(strip.x));
        light *= (metres < 0. ? smoothstep(0., .08, strip.y) : smoothstep(0., 4., metres) * (.75 + 1.8 * exp(-metres * .014))) * (1. - smoothstep(.79, 1., strip.y));
        gl_FragColor = vec4(hue * 1.25, light);
        #include <colorspace_fragment>
      }`,
  }));
  const streaks = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1, 1, 24)), look, lamps.length));
  lamps.forEach(({ at, colour, bright }, index) => {
    streaks.setMatrixAt(index, new THREE.Matrix4().makeScale(bright ? 2 : 1, 1, 1).setPosition(at.x, 0, at.z));
    streaks.setColorAt(index, colour);
  });
  streaks.frustumCulled = false;
  streaks.renderOrder = 2;
  return streaks;
}

/**
 * The town hall in the wet ground: drawn once as seen from `from` metres before its steps, then left lying there.
 * A true mirror image would slide along the road with whoever walks. This one stays put and shrinks as you leave it.
 */
export function laid(keep: <T extends { dispose: () => void }>(thing: T) => T, paved: THREE.Texture, { front, wide, high, from, eye }: { front: number; wide: number; high: number; from: number; eye: number }) {
  const seen = keep(new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: paved.anisotropy, samples: 4 }));
  const reach = from * 0.92;
  const look = keep(new THREE.ShaderMaterial({
    uniforms: { seen: { value: seen.texture }, paved: { value: paved }, lit: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 at;
      void main() { at = vec2(position.x, (1. - uv.y) * ${reach.toFixed(2)}); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D seen, paved; uniform float lit; varying vec2 at;
      void main() {
        vec2 stone = texture2D(paved, vec2(at.x, ${front.toFixed(2)} + at.y) / vec2(${ACROSS.toFixed(1)}, ${DEEP.toFixed(1)})).rg;
        float left = ${from.toFixed(2)} - at.y;
        vec2 spot = vec2(at.x * ${from.toFixed(2)} / left / ${wide.toFixed(2)} + .5, at.y * ${eye.toFixed(2)} / left / ${high.toFixed(2)});
        spot.x += (stone.g - .5) * .012;
        vec3 hue = texture2D(seen, spot).rgb;
        float light = (.55 + stone.r * ${BRIGHT} * 1.1) * smoothstep(.5, .4, abs(spot.x - .5)) * (1. - smoothstep(.45, 1., at.y / ${reach.toFixed(2)}));
        gl_FragColor = vec4(hue * 1.1 * lit, light);
        #include <colorspace_fragment>
      }`,
  }));
  const image = new THREE.Mesh(keep(new THREE.PlaneGeometry(wide, reach)), look);
  image.rotation.x = -Math.PI / 2;
  image.position.set(0, 0.02, front + reach / 2);
  image.renderOrder = 2;
  const lens = new THREE.OrthographicCamera(-wide / 2, wide / 2, high, 0, 1, 200);
  lens.position.set(0, 0, front + 60);
  return { image, seen, lens };
}
