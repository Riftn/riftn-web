import * as T from 'three';
import { BENEATH, turned } from './beds';
import { ground, hill } from './ground';
import { haze, type Lights } from './light';
import { winter } from './season';
import { shine } from './stone';
import type { Kind, Tree } from './trees';
import type { Corner } from './wire';

/** A maple leaf as a fan round its middle: the tip, then notch and point in turn. The points have curled up as they dried. */
export function maple(shape: T.BufferGeometry) {
  const half = [[0.2, 0.08, 0.46], [0.76, 0.3, 0.64], [0.4, 0.06, 0.12], [0.6, 0.2, -0.16]], left = [...half].reverse().map(([x, y, z]) => [-x, y, z]);
  shape.setAttribute('position', new T.Float32BufferAttribute([[0, 0.02, 0.18], [0, 0.34, 1.05], ...half, [0, 0, -0.34], ...left].flat(), 3));
  shape.setIndex(Array.from({ length: 10 }, (_, i) => [0, i + 1, (i + 1) % 10 + 1]).flat());
}

/**
 * Leaves that came down before you did: thin in the middle of the square, thick
 * along the kerb and under the trees. Each is a small folded shape of its own,
 * which costs a graphics card far less than painting them into the stones.
 */
export function fallenLeaves(light: Lights, corners: Corner[], { fallen, field, kinds: sorts, wood, fine }: { fallen: { value: T.Texture }; field: { value: T.Vector4 }; kinds: Kind[]; wood: Tree[]; fine: boolean }) {
  let seed = 7; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const wanted = (fine ? 12000 : 4000) * (winter ? 0.12 : 1), spots: number[] = [], kinds: number[] = [], clump = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 0.61 + Math.sin(z * 0.43) * 2) * Math.sin(z * 0.53 + Math.sin(x * 0.37) * 2.2);
  for (let i = 0; i < wanted * 60 && spots.length < wanted * 4; i++) {
    const a = roll() * Math.PI * 2, out = Math.sqrt(roll()) * 1.3, x = Math.sin(a) * ground.rx * out, z = ground.z + Math.cos(a) * ground.rz * out, edge = T.MathUtils.smoothstep(out, 0.5, 1.02);
    if (roll() > (0.035 + edge ** 4 * (out > 1.02 ? Math.max(0.12, 0.55 - (out - 1.02) * 2) : 0.95)) * (0.15 + 0.85 * clump(x, z) ** 2) || z < -42 && Math.abs(x) < 26 || corners.some(corner => Math.hypot(corner.x - x, corner.z - z) < 3.1 * corner.s)) continue;
    spots.push(x, out > 1.03 ? hill(x, z) + 0.01 : 0.008, z, roll() * Math.PI * 2); kinds.push(0.055 + roll() * 0.05, roll(), roll());
  }
  // Under a tree they are its own colour, on top of those the lawn is painted with.
  wood.forEach(([tx, , tz, size, , near], i) => {
    const [red, green, , many] = turned(tx, tz), reach = sorts[i % sorts.length].reach * size; if (!near) return;
    for (let k = 0; k < (fine ? 120 : 34) * many * (winter ? 0.16 : 1); k++) { const a = roll() * Math.PI * 2, r = reach * (0.16 + Math.sqrt(roll()) * 0.9), x = tx + Math.sin(a) * r, z = tz + Math.cos(a) * r; if (Math.hypot(x / ground.rx, (z - ground.z) / ground.rz) > 1.04) { spots.push(x, hill(x, z) + 0.012, z, roll() * Math.PI * 2); kinds.push(0.055 + roll() * 0.05, roll() * 0.77, green / red > 0.4 ? 0.6 + roll() * 0.4 : roll() * 0.3); } }
  });
  const shape = new T.InstancedBufferGeometry(), many = light.places.length, count = spots.length / 4;
  maple(shape);
  shape.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(spots), 4)); shape.setAttribute('kind', new T.InstancedBufferAttribute(new Float32Array(kinds), 3)); shape.instanceCount = count;
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { fallen, field, places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches }, flash: light.flash }, side: T.DoubleSide,
    vertexShader: `
      uniform sampler2D fallen; uniform vec3 flash; uniform vec4 field; uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}]; attribute vec4 spot; attribute vec3 kind; varying vec3 vTone; varying float vRib; ${haze} ${shine} ${BENEATH}
      void main() {
        float away = distance(cameraPosition, spot.xyz); if (away > ${fine ? '46.' : '30.'}) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float c = cos(spot.w), s = sin(spot.w), size = kind.x * smoothstep(${fine ? '46., 30.' : '30., 18.'}, away); vec3 p = position * vec3(1., .25 + 1.3 * kind.y, 1.); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
        vec3 at = turn * p * size + spot.xyz, n = normalize(turn * vec3(-position.x * 1.2, 1., -position.z * .35)), light = texture2D(fallen, (spot.xz - field.xy) / field.zw).rgb; light *= light * 2.2; light *= .75 + .5 * n.y; light += beneath(length((spot.xz - vec2(0., ${ground.z.toFixed(1)})) / vec2(${ground.rx.toFixed(1)}, ${ground.rz.toFixed(1)}))) * .8;
        for (int i = 0; i < ${many}; i++) { vec3 to = places[i].xyz - at; float d = length(to), r = d / reaches[i]; if (r < 4.5 && places[i].w > .01) light += tints[i] * places[i].w * 1.9 / (1. + r * r * 3.) * (1. - r / 4.5) * max(dot(n, to / d), 0.); }
        vTone = hazy(mix(mix(vec3(.4, .15, .03), vec3(.5, .33, .06), kind.z), vec3(.2, .09, .03), step(.78, kind.y)) * (.55 + .7 * fract(kind.z * 7.)) * (light + flash * .6 + vec3(.018, .02, .035)), at); vRib = position.x; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `varying vec3 vTone; varying float vRib;
      void main() { gl_FragColor = vec4(vTone * (1. - .4 * smoothstep(.06, .015, abs(vRib))), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; return mesh;
}
