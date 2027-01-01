import * as T from 'three';
import { covered, ground, hill } from './ground';
import { haze, type Lights } from './light';
import { shine, type Stones } from './stone';
import { seasonal, winter } from './season';
import type { Tree } from './trees';

const FAR = 21, BLADES = 5;

/** Blades of grass along the kerb and longer ones round the trees, where no mower gets, for whoever comes near it. From the middle of the square none of this is drawn. */
export function grass(scene: T.Scene, shared: Stones, light: Lights, { fallen, field, wood, fine }: { fallen: T.Texture; field: { value: T.Vector4 }; wood: Tree[]; fine: boolean }) {
  const many = light.places.length, parts = 40, each = fine ? 760 : 300, spots: number[] = [], blades: number[] = [], index: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const a = i * 2.4 + Math.random(), r = 0.03 + Math.random() * 0.09, base = spots.length / 3;
    for (const [x, y] of [[-1, 0], [1, 0], [-0.75, 0.5], [0.75, 0.5], [0, 1]]) { spots.push(x, y, i / BLADES); blades.push(Math.cos(a) * r, Math.sin(a) * r, i * 1.9, 0.075 + Math.random() * 0.075); }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
  }
  const position = new T.Float32BufferAttribute(spots, 3), blade = new T.Float32BufferAttribute(blades, 4), material = new T.ShaderMaterial({
    uniforms: { ...shared, fallen: { value: fallen }, field, flash: light.flash, places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches } }, side: T.DoubleSide,
    vertexShader: `
      uniform sampler2D fallen; uniform vec4 field; uniform float time; uniform vec3 flash; uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}];
      attribute vec4 spot, blade; varying vec3 c; ${haze} ${shine}
      void main() {
        float a = spot.w * 40. + blade.z, up = position.y, away = distance(cameraPosition, spot.xyz), tall = blade.w * (.65 + .7 * fract(spot.w * 7.3)) * (spot.w > 1. ? 2.1 : ${seasonal('.7', '1.')}) * smoothstep(${FAR}., 12., away);
        vec2 way = vec2(cos(a), sin(a)), wind = vec2(sin(time * 1.3 + spot.x * .6 + spot.z * .4), .5 * sin(time * 2.3 + spot.w * 30.));
        vec3 at = spot.xyz + vec3(blade.x, 0., blade.y); at.y += tall * up * (1. - .2 * up); at.xz += up * up * tall * (way * .55 + vec2(.22, .1) * (wind.x + wind.y));
        // A blade is never thinner than a dot, or it would twinkle.
        vec2 to = normalize(cameraPosition.xz - at.xz); at.xz += vec2(-to.y, to.x) * position.x * max(.0065, away * .0009) * (tall > .001 ? 1. : 0.);
        vec3 light = texture2D(fallen, (spot.xz - field.xy) / field.zw).rgb; light *= light * 2.; light *= 1.12 + .75 * smoothstep(.18, 1.1, light.r); light += flash * .55;
        for (int i = 0; i < ${many}; i++) { float r = distance(places[i].xyz, spot.xyz) / reaches[i]; if (r < 4.5 && places[i].w > .01) light += tints[i] * places[i].w * .8 / (1. + r * r * 3.) * (1. - r / 4.5); }
        c = vec3(.17, .3, .07) * (.6 + .7 * cloudy(spot.xz * .35)) * mix(vec3(1.), vec3(1.5, 1.05, .8), step(.8, fract(spot.w * 13.7 + position.z)) * .8) * mix(.5, 1.75, up) * light;
        ${seasonal('c = mix(vec3(.15, .125, .1) * (.7 + .8 * up), vec3(.5, .56, .67), (.25 + .7 * up) * (.5 + .5 * step(.3, fract(spot.w * 5.1 + position.z)))) * light;')}
        c = hazy(c, at); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `varying vec3 c; void main() { gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const patches: { mesh: T.Mesh; shape: T.InstancedBufferGeometry; x: number; z: number; count: number; sparse: number }[] = [];
  /** `sparse`: how often its number is halved once there is snow on it. */
  const sow = (own: number[], x: number, z: number, wide: number, sparse: number) => {
    const shape = new T.InstancedBufferGeometry(), count = own.length / 4;
    shape.setAttribute('position', position); shape.setAttribute('blade', blade); shape.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(own), 4)); shape.setIndex(index); shape.instanceCount = count;
    shape.boundingSphere = new T.Sphere(new T.Vector3(x, 0.2, z), wide);
    const mesh = new T.Mesh(shape, material); mesh.visible = false; scene.add(mesh); patches.push({ mesh, shape, x, z, count, sparse });
  };
  for (let i = 0; i < parts; i++) {
    const own: number[] = [];
    while (own.length < each * 4) {
      const a = (i + Math.random()) / parts * Math.PI * 2, out = 1.036 + Math.random() ** 1.5 * 0.137, x = Math.sin(a) * ground.rx * out, z = ground.z + Math.cos(a) * ground.rz * out;
      if (Math.abs(x) < 13.7 && z < -38) { if (Math.random() < 0.002) break; continue; }
      if (!covered(x, z)) own.push(x, hill(x, z) - 0.012, z, Math.random());
    }
    if (own.length < each * 4) continue;
    const middle = (i + 0.5) / parts * Math.PI * 2; sow(own, Math.sin(middle) * ground.rx * 1.09, ground.z + Math.cos(middle) * ground.rz * 1.09, 4.6, 3);
  }
  // Trees that stand side by side share a patch.
  const near = wood.filter(tree => tree[5]), way = ([x, , z]: Tree) => Math.floor((Math.atan2(x / ground.rx, (z - ground.z) / ground.rz) / Math.PI + 1) * 12);
  for (let part = 0; part < 24; part++) {
    const mine = near.filter(tree => way(tree) === part), own: number[] = []; if (!mine.length) continue;
    for (const [tx, , tz, size] of mine) for (let k = 0; k < (fine ? 64 : 24); k++) { const a = Math.random() * 6.283, r = size * (0.34 + Math.random() ** 2 * 0.5), x = tx + Math.sin(a) * r, z = tz + Math.cos(a) * r; if (!covered(x, z)) own.push(x, hill(x, z) - 0.012, z, 1 + Math.random()); }
    const x = mine.reduce((sum, tree) => sum + tree[0], 0) / mine.length, z = mine.reduce((sum, tree) => sum + tree[2], 0) / mine.length; sow(own, x, z, 1.5 + Math.max(...mine.map(tree => Math.hypot(tree[0] - x, tree[2] - z))), 1);
  }
  return { see(eye: T.Vector3) { for (const { mesh, shape, x, z, count, sparse } of patches) { const away = Math.hypot(eye.x - x, eye.z - z); mesh.visible = away < FAR + 3; shape.instanceCount = (away < 12 ? count : count >> 1) >> (winter ? sparse : 0); } } };
}
