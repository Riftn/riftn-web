import * as T from 'three';
import { airy, at, ease } from './kit';
import { ceiling } from './station';

/** The song: how long one beat lasts, where the first one falls, and when the last chord lands. */
const BEAT = 60 / 123.75, FIRST = -0.035, LENGTH = 13.4;
const colours = ['#ffb800', '#ff1f6d', '#00b7ff', '#7a3cff', '#12e07a', '#ff5a14', '#ffffff'];
const beams = ['#ff4f8b', '#35d6ff', '#ffcf3f', '#8f6bff', '#5dffa0', '#ff7a3c'];
/** Where the paper is thrown from: low, along both sides of the room and at the back. */
const cannons: [number, number, number][] = [[-5.2, 6.4, 1], [5.2, 6.4, -1], [-5.2, 0.8, 1], [5.2, 0.8, -1], [-5.2, -5, 1], [5.2, -5, -1]];

type Bit = { p: T.Vector3; v: T.Vector3; axis: T.Vector3; angle: number; spin: number; sway: number; life: number; size: number; landed: boolean };
const hash = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };

/** A party in time with the song: foil that tumbles, catches the light and settles, ribbons, moving light, and fireworks over the city. */
export function celebration(scene: T.Scene, compact: boolean, still: boolean) {
  const limit = compact ? 480 : 1500;
  // Foil: a little curved, so every piece flashes as it turns.
  const shape = new T.PlaneGeometry(0.062, 0.1, 1, 4), corners = shape.attributes.position;
  for (let i = 0; i < corners.count; i++) corners.setZ(i, 0.02 * Math.cos(corners.getY(i) * 28));
  shape.computeVertexNormals();
  const foil = new T.InstancedMesh(shape, new T.MeshStandardMaterial({ side: T.DoubleSide, metalness: 0.3, roughness: 0.26, envMapIntensity: 1.5 }), limit);
  const tint = new T.Color(), pose = new T.Object3D(), bits: Bit[] = [];
  for (let i = 0; i < limit; i++) foil.setColorAt(i, tint.set(colours[i % colours.length]));
  foil.count = 0; foil.frustumCulled = false; scene.add(airy(foil));
  let next = 0;
  const throwFrom = (from: T.Vector3, way: T.Vector3, amount: number, spread: number) => {
    for (let i = 0; i < amount; i++) {
      const bit: Bit = {
        p: from.clone(), v: way.clone().multiplyScalar(0.45 + Math.random() * 0.75).add(at((Math.random() - 0.5) * spread, (Math.random() - 0.3) * spread, (Math.random() - 0.5) * spread)),
        axis: at(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), angle: Math.random() * 6, spin: 5 + Math.random() * 11, sway: Math.random() * 6, life: 10 + Math.random() * 4, size: 0.75 + Math.random() * 0.7, landed: false,
      };
      // Every place keeps its own colour, so a place is reused and never moved.
      if (bits.length < limit) bits.push(bit); else bits[next++ % limit] = bit;
    }
  };

  // Ribbons fly by themselves on the graphics card: each point follows the path a moment behind the one before it.
  const lanes = compact ? 14 : 42, strip = new T.PlaneGeometry(1, 1, 1, 44), start = new Float32Array(lanes * 4), kick = new Float32Array(lanes * 4), dye = new Float32Array(lanes * 3);
  const ribbons = new T.InstancedBufferGeometry(); ribbons.index = strip.index; ribbons.attributes.uv = strip.attributes.uv; ribbons.attributes.position = strip.attributes.position; ribbons.instanceCount = lanes;
  for (let i = 0; i < lanes; i++) {
    const [x, z, way] = cannons[i % cannons.length], wave = Math.floor(i / cannons.length) % 3;
    start.set([x, 0.7, z, [0, 4, 8][wave] * BEAT * 2], i * 4);
    kick.set([way * (3.2 + hash(i) * 4.4), 6.6 + hash(i + 50) * 2.6, (hash(i + 90) - 0.5) * 5, hash(i + 7) * 6], i * 4);
    tint.set(colours[(i * 3 + 1) % 6]); dye.set([tint.r, tint.g, tint.b], i * 3);
  }
  ribbons.setAttribute('start', new T.InstancedBufferAttribute(start, 4)); ribbons.setAttribute('kick', new T.InstancedBufferAttribute(kick, 4)); ribbons.setAttribute('dye', new T.InstancedBufferAttribute(dye, 3));
  const ribbon = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } }, side: T.DoubleSide,
    vertexShader: `uniform float time; attribute vec4 start, kick; attribute vec3 dye; varying vec3 ink; varying float seen, turn;
      vec3 path(float t) {
        float slow = (1. - exp(-1.7 * t)) / 1.7;
        vec3 p = start.xyz + kick.xyz * slow; p.y -= 1.15 * (t - slow) * 1.25;
        float curl = min(1., t * 1.4);
        p += vec3(cos(t * 7. + kick.w), sin(t * 5. + kick.w) * .5, sin(t * 7. + kick.w)) * .13 * curl;
        p.y = max(p.y, .015 + .01 * sin(t * 20.));
        return p;
      }
      void main() {
        float age = time - start.w, along = age - uv.y * .62, t = max(0., along);
        vec3 here = path(t), ahead = path(t + .03) - here;
        vec3 side = normalize(cross(ahead + vec3(0., 1e-4, 1e-4), vec3(sin(t * 9. + kick.w), .4, cos(t * 9. + kick.w))));
        here += side * (uv.x - .5) * .05;
        ink = dye; turn = side.y; seen = step(0., along) * smoothstep(9., 7.6, age);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(here, 1.);
        if (seen <= 0.) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `varying vec3 ink; varying float seen, turn; void main() { if (seen < .02) discard; float shine = pow(abs(turn), 6.); gl_FragColor = vec4(ink * (.55 + .4 * abs(turn)) + shine * .5, 1.); }`,
  });
  const streamers = new T.Mesh(ribbons, ribbon); streamers.frustumCulled = false; streamers.visible = false; scene.add(airy(streamers));

  // Beams of coloured light from the roof that sweep the room.
  const cone = new T.CylinderGeometry(0.03, 0.85, 1, 24, 1, true); cone.translate(0, -0.5, 0);
  const rays = Array.from({ length: compact ? 4 : 6 }, (_, i) => {
    const material = new T.ShaderMaterial({
      uniforms: { tone: { value: new T.Color(beams[i]) }, power: { value: 0 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: 'varying float along; varying vec3 face, eye; void main() { along = -position.y; vec4 p = modelViewMatrix * vec4(position, 1.); face = normalMatrix * normal; eye = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 tone; uniform float power; varying float along; varying vec3 face, eye; void main() { float soft = pow(abs(dot(normalize(face), normalize(eye))), 2.2); gl_FragColor = vec4(tone * power * soft * (1. - along) * (1. - along * .5) * smoothstep(1.2, 5., length(eye)), 1.); }',
    });
    const ray = new T.Mesh(cone, material);
    ray.position.set(i % 2 ? 2.6 : -2.6, ceiling(2.6) - 0.3, 5.6 - Math.floor(i / 2) * 5.2); ray.scale.set(1.8, 11, 1.8); ray.visible = false; ray.frustumCulled = false;
    scene.add(airy(ray));
    return { ray, material };
  });
  const lamps = [0, 1, 2].map(i => { const lamp = new T.PointLight('#ffffff', 0, 11, 1.3); lamp.position.set(i % 2 ? 1.4 : -1.4, 3, 5 - i * 5); scene.add(lamp); return lamp; });

  // Fireworks over the city, seen through the glass on every side.
  const shells = compact ? 7 : 16, sparks = compact ? 70 : 150, dots = new T.BufferGeometry(), away = new Float32Array(shells * sparks * 3), middle = new Float32Array(shells * sparks * 4), glow = new Float32Array(shells * sparks * 3);
  for (let i = 0; i < shells; i++) {
    const side = i % 4, spread = (hash(i + 3) - 0.5) * 17, high = 5 + hash(i + 11) * 4.5, far = 17 + hash(i) * 2;
    const spot = side === 0 || side === 3 ? [spread, high, -far] : side === 1 ? [-far, high, spread] : [far, high, spread];
    tint.set(colours[i % 6]);
    for (let k = 0; k < sparks; k++) {
      const n = i * sparks + k, y = 1 - 2 * (k + 0.5) / sparks, a = k * 2.399963, r = Math.sqrt(1 - y * y), power = 2.3 + hash(n) * 0.7;
      away.set([r * Math.cos(a) * power, y * power, r * Math.sin(a) * power], n * 3); middle.set([...spot, 0.4 + i * (LENGTH - 1.8) / shells], n * 4); glow.set([tint.r, tint.g, tint.b], n * 3);
    }
  }
  dots.setAttribute('position', new T.BufferAttribute(away, 3)); dots.setAttribute('middle', new T.BufferAttribute(middle, 4)); dots.setAttribute('glow', new T.BufferAttribute(glow, 3));
  const spark = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, size: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, size; attribute vec4 middle; attribute vec3 glow; varying vec3 ink; varying float power;
      void main() {
        float age = time - middle.w, open = 1. - exp(-2.6 * max(age, 0.));
        vec3 p = middle.xyz + position * open; p.y -= .55 * age * age;
        power = step(0., age) * smoothstep(2.1, .5, age); ink = mix(vec3(1.), glow, smoothstep(0., .25, age));
        vec4 seen = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * seen; gl_PointSize = power > 0. ? size * 5.4 / -seen.z * (.5 + .5 * power) : 0.;
      }`,
    fragmentShader: 'varying vec3 ink; varying float power; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(ink * power * 2.2 * smoothstep(1., .1, d), 1.); }',
  });
  const works = new T.Points(dots, spark); works.frustumCulled = false; works.visible = false; scene.add(airy(works));

  let time = LENGTH + 20, shot = -1, party = 0;
  /** Loud on the beat, falling until the next. */
  const pulse = () => { const beat = (time - FIRST) / BEAT; return still ? 0.6 : 1 - (beat - Math.floor(beat)) * 0.75; };
  return {
    begin() { time = 0; shot = -1; },
    /** How much of a party it is right now, from 0 to 1, and how hard the beat hits. */
    get mood() { return { party, pulse: pulse() }; },
    pop(from: T.Vector3, amount: number) { throwFrom(from, at(0, 3.2, 0), compact ? amount / 3 : amount, 3); },
    step(dt: number, height: number) {
      time += dt;
      const on = time < LENGTH;
      party += (Number(on) - party) * ease(on ? 5 : 1.6, dt);
      if (on) {
        // The room fires on every fourth beat: both sides at first, then one place after another.
        const now = Math.floor((time - FIRST) / (BEAT * 4));
        if (now !== shot) {
          shot = now;
          cannons.forEach(([x, z, way], i) => { if (now % 2 === 0 || i % 3 === ((now - 1) / 2) % 3) throwFrom(at(x, 0.6, z), at(way * 4.6, 7.4, 0), Math.round(limit / (now ? 26 : 13)), 3.4); });
        }
      }
      ribbon.uniforms.time.value = time; streamers.visible = time < 14.5;
      spark.uniforms.time.value = time; spark.uniforms.size.value = height * 0.055; works.visible = time < LENGTH + 2;
      const hit = pulse();
      rays.forEach(({ ray, material }, i) => {
        ray.visible = party > 0.01; material.uniforms.power.value = party * (0.16 + 0.26 * hit);
        const sweepBy = time * Math.PI / (BEAT * 8) + i * 1.9;
        ray.rotation.set(Math.sin(sweepBy) * 0.5, 0, Math.cos(sweepBy * 0.75) * 0.62);
      });
      lamps.forEach((lamp, i) => {
        const turn = (Math.max(0, time) / (BEAT * 4) + i * 2) % beams.length, from = Math.floor(turn);
        lamp.color.set(beams[from]).lerp(tint.set(beams[(from + 1) % beams.length]), T.MathUtils.smoothstep(turn - from, 0.7, 1));
        lamp.intensity = party * (9 + 15 * hit);
      });
      if (!bits.length && !foil.count) return;
      if (bits.every(bit => (bit.life -= dt) <= 0)) bits.length = 0;
      for (const [i, bit] of bits.entries()) {
        if (bit.landed || bit.life <= 0) continue;
        // Paper slows down fast, then flutters from side to side as it falls.
        const drag = Math.exp(-1.55 * dt); bit.v.multiplyScalar(drag); bit.v.y -= 2.35 * dt;
        bit.angle += bit.spin * dt; bit.sway += dt * 3.1;
        bit.p.addScaledVector(bit.v, dt); bit.p.x += Math.sin(bit.sway) * 0.42 * dt; bit.p.z += Math.cos(bit.sway * 0.8) * 0.42 * dt;
        if (Math.abs(bit.p.x) > 5.7) { bit.p.x = Math.sign(bit.p.x) * 5.7; bit.v.x *= -0.3; }
        if (bit.p.y < 0.012) { bit.p.y = 0.012 + (i % 7) * 0.002; bit.landed = true; }
      }
      bits.forEach((bit, i) => {
        pose.position.copy(bit.p);
        if (bit.landed) pose.rotation.set(-Math.PI / 2, 0, bit.angle); else pose.quaternion.setFromAxisAngle(bit.axis, bit.angle);
        pose.scale.setScalar(bit.size * T.MathUtils.clamp(bit.life, 0, 1)); pose.updateMatrix(); foil.setMatrixAt(i, pose.matrix);
      });
      foil.count = bits.length; foil.instanceMatrix.needsUpdate = true;
    },
  };
}
