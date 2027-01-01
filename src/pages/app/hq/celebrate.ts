import * as T from 'three';
import { annex } from './floor';
import { airy, at, ease } from './kit';
import { fireworks, type Sky } from './fireworks';
import { BEAT, champagne, FIRST, LENGTH, lightShow, palettes, type Fixtures } from './lightshow';
import { smoke } from './smoke';
import { ceiling } from './station';

/** Where the paper is thrown from: low, along both sides of the room and at the back. */
const cannons: [number, number, number][] = [[-5.2, 6.4, 1], [5.2, 6.4, -1], [-5.2, 0.8, 1], [5.2, 0.8, -1], [-5.2, -5, 1], [5.2, -5, -1]];

type Bit = { p: T.Vector3; v: T.Vector3; axis: T.Vector3; angle: number; spin: number; sway: number; life: number; size: number; landed: boolean };
const hash = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };

/** A party in time with the song: foil that tumbles, catches the light and settles, ribbons, moving light, smoke, a city that flashes along, and fireworks on both sides. */
export function celebration(scene: T.Scene, fittings: Fixtures, compact: boolean, still: boolean, year?: number) {
  const limit = compact ? 480 : 1500;
  // Foil: a little curved, so every piece flashes as it turns.
  const shape = new T.PlaneGeometry(0.062, 0.1, 1, 4), corners = shape.attributes.position;
  for (let i = 0; i < corners.count; i++) corners.setZ(i, 0.02 * Math.cos(corners.getY(i) * 28));
  shape.computeVertexNormals();
  const foil = new T.InstancedMesh(shape, new T.MeshStandardMaterial({ side: T.DoubleSide, metalness: 0.3, roughness: 0.26, envMapIntensity: 1.5 }), limit);
  const tint = new T.Color(), pose = new T.Object3D(), bits: Bit[] = [], gone = new T.Matrix4().makeScale(0, 0, 0);
  let colours = palettes[0];
  const paint = () => { for (let i = 0; i < limit; i++) foil.setColorAt(i, tint.set(i % 7 === 6 ? '#ffffff' : colours[i % 7])); if (foil.instanceColor) foil.instanceColor.needsUpdate = true; };
  paint();
  foil.count = 0; foil.frustumCulled = false; scene.add(airy(foil));
  let next = 0;
  const throwFrom = (from: T.Vector3, way: T.Vector3, amount: number, spread: number) => {
    for (let i = 0; i < amount; i++) {
      const bit: Bit = {
        p: from.clone(), v: way.clone().multiplyScalar(0.45 + Math.random() * 0.75).add(at((Math.random() - 0.5) * spread, (Math.random() - 0.3) * spread, (Math.random() - 0.5) * spread)),
        axis: at(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), angle: Math.random() * 6, spin: 5 + Math.random() * 11, sway: Math.random() * 6, life: 12, size: 0.75 + Math.random() * 0.7, landed: false,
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
      uniforms: { tone: { value: new T.Color(colours[i]) }, power: { value: 0 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: 'varying float along; varying vec3 face, eye; void main() { along = -position.y; vec4 p = modelViewMatrix * vec4(position, 1.); face = normalMatrix * normal; eye = -p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 tone; uniform float power; varying float along; varying vec3 face, eye; void main() { float soft = pow(abs(dot(normalize(face), normalize(eye))), 2.2); gl_FragColor = vec4(tone * power * soft * (1. - along) * (1. - along * .5) * smoothstep(1.2, 5., length(eye)), 1.); }',
    });
    const ray = new T.Mesh(cone, material);
    ray.position.set(i % 2 ? 2.6 : -2.6, ceiling(2.6) - 0.3, 5.6 - Math.floor(i / 2) * 5.2); ray.scale.set(1.8, 11, 1.8); ray.visible = false; ray.frustumCulled = false;
    scene.add(airy(ray));
    return { ray, material };
  });
  const lamps = [0, 1, 2].map(i => { const lamp = new T.PointLight('#ffffff', 0, 11, 1.3); lamp.position.set(i % 2 ? 1.4 : -1.4, 3, 5 - i * 5); scene.add(lamp); return lamp; });

  const works = fireworks(scene, compact, year), jets = smoke(scene, compact ? cannons.slice(0, 4) : cannons, compact), lights = lightShow(fittings, still);

  let time = LENGTH + 20, shot = -1, party = 0, firing = 0, sweep = 1;
  /** Loud on the beat, falling until the next. */
  const pulse = () => { const beat = (time - FIRST) / BEAT; return still ? 0.6 : 1 - (beat - Math.floor(beat)) * 0.75; };
  return {
    /** `roll` decides the colours, the order of the lights and what is in the sky. The same roll is the same party on every screen. */
    begin(camera: T.PerspectiveCamera, roll: () => number, gold = false) {
      const pick = Math.floor(roll() * palettes.length);
      time = 0; shot = -1; colours = gold ? champagne : palettes[pick]; paint();
      for (let i = 0; i < lanes; i++) { tint.set(colours[(i * 3 + 1) % 6]); dye.set([tint.r, tint.g, tint.b], i * 3); }
      ribbons.attributes.dye.needsUpdate = true; rays.forEach(({ material }, i) => material.uniforms.tone.value.set(colours[i % 6]));
      const first = Math.floor(roll() * 4), way = roll() < 0.5 ? 1 : 3;
      lights.begin(colours, [0, 1, 2, 3].map(i => (first + i * way) % 4)); jets.begin(Math.floor(roll() * 3)); firing = Math.floor(roll() * 3); sweep = 0.7 + roll() * 0.6;
      works.aim(camera, colours, roll);
    },
    /** Fireworks over the city while nobody is dancing. */
    sky(dt: number, camera: T.PerspectiveCamera, mood: Sky) { works.drift(dt, camera, mood, champagne); },
    /** How much of a party it is right now, from 0 to 1, and how hard the beat hits. */
    get mood() { return { party, pulse: pulse() }; },
    get time() { return time; },
    /** Paper on the floor, and a sweep that pulls it in. */
    left: () => bits.filter(bit => bit.landed && bit.life >= 1 && Math.abs(bit.p.x) < 5.75 && bit.p.z < 8.7 && bit.p.z > -8.7 - annex).map(bit => bit.p),
    sweep(from: T.Vector3, reach: number) {
      for (const bit of bits) {
        if (!bit.landed || bit.life <= 0) continue;
        const x = from.x - bit.p.x, z = from.z - bit.p.z, gap = Math.hypot(x, z);
        if (gap > reach) continue;
        bit.life = Math.min(bit.life, 0.45); bit.p.x += x * 0.12; bit.p.z += z * 0.12;
      }
    },
    pop(from: T.Vector3, amount: number) { throwFrom(from, at(0, 3.2, 0), compact ? amount / 3 : amount, 3); },
    step(dt: number, width: number, height: number) {
      time += dt;
      const on = time < LENGTH;
      party += (Number(on) - party) * ease(on ? 5 : 1.6, dt);
      if (on) {
        // The room fires on every fourth beat: both sides at first, then in turns that change from party to party.
        const now = Math.floor((time - FIRST) / (BEAT * 4));
        if (now !== shot) {
          shot = now;
          cannons.forEach(([x, z, way], i) => { if (now % 2 === 0 || (firing ? firing === 1 ? i % 2 === ((now - 1) / 2) % 2 : Math.floor(i / 2) === ((now - 1) / 2) % 3 : i % 3 === ((now - 1) / 2) % 3)) throwFrom(at(x, 0.6, z), at(way * 4.6, 7.4, 0), Math.round(limit / (now ? 26 : 13)), 3.4); });
        }
      }
      ribbon.uniforms.time.value = time; streamers.visible = time < 14.5;
      works.step(time, width, height); lights.step(time, party);
      const hit = pulse();
      rays.forEach(({ ray, material }, i) => {
        ray.visible = party > 0.01; material.uniforms.power.value = party * (0.16 + 0.26 * hit);
        const sweepBy = time * sweep * Math.PI / (BEAT * 8) + i * 1.9;
        ray.rotation.set(Math.sin(sweepBy) * 0.5, 0, Math.cos(sweepBy * 0.75) * 0.62);
      });
      lamps.forEach((lamp, i) => {
        const turn = (Math.max(0, time) / (BEAT * 4) + i * 2) % 6, from = Math.floor(turn);
        lamp.color.set(colours[from]).lerp(tint.set(colours[(from + 1) % 6]), T.MathUtils.smoothstep(turn - from, 0.7, 1));
        lamp.intensity = party * (12 + 16 * hit);
      });
      jets.step(time, party, lamps[0].color);
      if (!bits.length && !foil.count) return;
      let alive = false;
      for (const [i, bit] of bits.entries()) {
        // What has landed stays for the cleaners, and goes by itself if they miss it.
        if (!bit.landed || bit.life < 1 || time > 58) bit.life -= dt;
        if (bit.life > 0) alive = true;
        if (bit.landed || bit.life <= 0) continue;
        // Paper slows down fast, then flutters from side to side as it falls.
        const drag = Math.exp(-1.55 * dt); bit.v.multiplyScalar(drag); bit.v.y -= 2.35 * dt;
        bit.angle += bit.spin * dt; bit.sway += dt * 3.1;
        bit.p.addScaledVector(bit.v, dt); bit.p.x += Math.sin(bit.sway) * 0.42 * dt; bit.p.z += Math.cos(bit.sway * 0.8) * 0.42 * dt;
        if (Math.abs(bit.p.x) > 5.7) { bit.p.x = Math.sign(bit.p.x) * 5.7; bit.v.x *= -0.3; }
        if (bit.p.y < 0.012) { bit.p.y = 0.012 + (i % 7) * 0.002; bit.landed = true; }
      }
      bits.forEach((bit, i) => {
        if (bit.life <= 0) { foil.setMatrixAt(i, gone); return; }
        pose.position.copy(bit.p);
        if (bit.landed) pose.rotation.set(-Math.PI / 2, 0, bit.angle); else pose.quaternion.setFromAxisAngle(bit.axis, bit.angle);
        pose.scale.setScalar(bit.size * T.MathUtils.clamp(bit.life, 0, 1)); pose.updateMatrix(); foil.setMatrixAt(i, pose.matrix);
      });
      if (!alive) bits.length = 0;
      foil.count = bits.length; foil.instanceMatrix.needsUpdate = true;
    },
  };
}
