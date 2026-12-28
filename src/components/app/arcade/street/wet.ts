/** Light lying on the wet stones, stretched from its lamp towards the eye, or to a place of its own. */
import * as THREE from 'three';

/** Metres before the stones repeat: eight along, sixteen deep, so the bond still meets at the seam. */
const ACROSS = 10, DEEP = 12.8, BRIGHT = 1.33;

/**
 * How much light each spot of the paving throws back, and how far it bends it. Drawn once into a texture,
 * so the card can blend what is too fine to show far away. The ripples are soft and wider than one step
 * between two frames of walking: anything finer flickers instead of passing by.
 */
function stones() {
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

/** With `to` the light lies still between the two: what is seen from all along the street would else follow you over the ground. */
export interface Lamp { at: THREE.Vector3; to?: THREE.Vector3; colour: THREE.Color }

export function wetLight(keep: <T extends { dispose: () => void }>(thing: T) => T, lamps: Lamp[], sharp: number) {
  const paved = keep(stones());
  paved.anisotropy = sharp;
  const look = keep(new THREE.ShaderMaterial({
    uniforms: { paved: { value: paved } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */`
      varying vec2 paving, strip; varying vec3 hue;
      void main() {
        vec2 source = instanceMatrix[3].xz, still = instanceMatrix[0].xz;
        bool lies = dot(still, still) > 0.;
        vec2 ray = lies ? still : cameraPosition.xz - source;
        float reach = max(length(ray), .01);
        vec2 forward = ray / reach, across = vec2(-forward.y, forward.x);
        strip = vec2(position.x * 2., uv.y);
        paving = source + forward * strip.y * (lies ? reach : min(210., reach * .97)) + across * strip.x * 1.35;
        // Lamps look deeper in water than in the air.
        float grey = dot(instanceColor, vec3(.3, .59, .11));
        hue = max(vec3(0.), mix(vec3(grey), instanceColor, 1.7));
        gl_Position = projectionMatrix * viewMatrix * vec4(paving.x, .026, paving.y, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D paved; varying vec2 paving, strip; varying vec3 hue;
      void main() {
        vec2 stone = texture2D(paved, paving / vec2(${ACROSS.toFixed(1)}, ${DEEP.toFixed(1)})).rg;
        float x = abs(strip.x + stone.g - .5), beam = exp(-x * 6.) + .28 * exp(-x * 2.9);
        // Nothing left at the sides of the strip, or its edge would sweep over the stones.
        float light = stone.r * ${BRIGHT} * beam * smoothstep(1., .7, abs(strip.x));
        light *= smoothstep(0., .08, strip.y) * (1. - smoothstep(.79, 1., strip.y));
        gl_FragColor = vec4(hue * 1.25, light);
        #include <colorspace_fragment>
      }`,
  }));
  const streaks = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), look, lamps.length));
  lamps.forEach(({ at, to, colour }, index) => {
    const place = new THREE.Matrix4().makeTranslation(at.x, 0, at.z);
    place.elements[0] = to ? to.x - at.x : 0;
    place.elements[2] = to ? to.z - at.z : 0;
    streaks.setMatrixAt(index, place);
    streaks.setColorAt(index, colour);
  });
  streaks.frustumCulled = false;
  streaks.renderOrder = 2;
  return streaks;
}
