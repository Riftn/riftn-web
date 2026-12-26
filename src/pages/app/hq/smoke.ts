import * as T from 'three';
import { airy } from './kit';
import { BEAT } from './lightshow';

/** Smoke machines come up out of the floor and shoot tall white jets that spread, catch the coloured light and drift away. */
export function smoke(scene: T.Scene, spots: [number, number, number][], compact: boolean) {
  const puffs = compact ? 13 : 26, total = spots.length * puffs, from = new Float32Array(total * 4), kick = new Float32Array(total * 4);
  spots.forEach(([x, z, way], i) => {
    for (let k = 0; k < puffs; k++) {
      const n = i * puffs + k, wild = Math.random();
      // The rows take turns: near, middle, far.
      from.set([x, 0.42, z, k / puffs * 1.9 * BEAT], n * 4);
      kick.set([way * (0.9 + Math.random() * 0.9), 12 + wild * 6, (Math.random() - 0.5) * 1.2, Math.random()], n * 4);
    }
  });
  const plane = new T.PlaneGeometry(2, 2), shape = new T.InstancedBufferGeometry();
  shape.index = plane.index; shape.attributes.position = plane.attributes.position; shape.attributes.uv = plane.attributes.uv; shape.instanceCount = total;
  shape.setAttribute('from', new T.InstancedBufferAttribute(from, 4)); shape.setAttribute('kick', new T.InstancedBufferAttribute(kick, 4));
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, party: { value: 0 }, order: { value: 0 }, tone: { value: new T.Color() } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float time, order; attribute vec4 from, kick; varying vec2 at; varying float age, seed, clear;
      void main() {
        // All at once, row after row, or one side and then the other.
        float row = order < .5 ? 0. : order < 1.5 ? (6.4 - from.z) / 5.7 : step(0., from.x) * 2.;
        float since = time - from.w - row * ${(BEAT * 2).toFixed(4)}, every = ${(BEAT * 8).toFixed(4)}; age = since < 0. ? 9. : mod(since, every) / 3.1; seed = kick.w; at = position.xy;
        float t = age * 3.1; vec3 p = from.xyz + kick.xyz * (1. - exp(-3.4 * t)) / 3.4; p.y += .16 * t; p.x += sin(t * .9 + seed * 6.) * .22 * t;
        vec4 eye = viewMatrix * vec4(p, 1.);
        clear = smoothstep(.9, 3.2, -eye.z); eye.xy += position.xy * (.09 + .95 * (1. - exp(-1.5 * t))) * (.75 + .5 * seed);
        gl_Position = age >= 1. || clear <= 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * eye;
      }`,
    fragmentShader: `uniform float party; uniform vec3 tone; varying vec2 at; varying float age, seed, clear;
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(grain(i), grain(i + vec2(1., 0.)), f.x), mix(grain(i + vec2(0., 1.)), grain(i + 1.), f.x), f.y); }
      void main() {
        float turn = seed * 6.3 + age * 1.2; vec2 p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * at * 1.7 + seed * 37.;
        float shapeOf = cloud(p) * .55 + cloud(p * 2.3 + 5.) * .3 + cloud(p * 5.1) * .15, body = smoothstep(1., .15, length(at)) * smoothstep(.22, .75, shapeOf);
        float thick = body * smoothstep(1., .35, age) * mix(.8, .42, min(1., age * 2.5)) * clear * party;
        if (thick < .004) discard;
        gl_FragColor = vec4(mix(vec3(.92, .95, 1.), tone, .14 + .3 * age) * (.72 + .4 * shapeOf + .14 * at.y), thick);
      }`,
  });
  const cloud = new T.Mesh(shape, material); cloud.frustumCulled = false; cloud.visible = false; cloud.renderOrder = 3; scene.add(airy(cloud));
  const machines = new T.Group(), shell = new T.MeshStandardMaterial({ color: 0x1b202c, metalness: 0.6, roughness: 0.35 }), steel = new T.MeshStandardMaterial({ color: 0xc4cad3, metalness: 1, roughness: 0.2 });
  const box = new T.BoxGeometry(0.4, 0.26, 0.34), nozzle = new T.CylinderGeometry(0.075, 0.1, 0.16, 20);
  for (const [x, z] of spots) { const base = new T.Mesh(box, shell), pipe = new T.Mesh(nozzle, steel); base.position.set(x, 0.13, z); pipe.position.set(x, 0.33, z); machines.add(base, pipe); }
  machines.visible = false; scene.add(machines);
  return { begin(order: number) { material.uniforms.order.value = order; }, step(time: number, party: number, tone: T.Color) {
    cloud.visible = machines.visible = party > 0.01; machines.position.y = -0.45 * (1 - Math.min(1, party * 1.3));
    material.uniforms.time.value = time; material.uniforms.party.value = party; material.uniforms.tone.value.copy(tone);
  } };
}
