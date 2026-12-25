import * as T from 'three';
import { ground } from './ground';
import { haze, nowhere, thin, type Lights } from './light';
import { MIRROR } from './crowd';
import type { Corner } from './wire';

/**
 * Pigeons that potter about where nobody stands, and take off together when
 * somebody walks up. A few more circle the clock tower. Each visitor has their
 * own: nothing about them is sent anywhere.
 */
type Spot = { x: number; y: number; z: number; turn: number; long: number; wide: number };
type Bird = { x: number; y: number; z: number; face: number; toX: number; toZ: number; wait: number; peck: number; head: number; phase: number; size: number; delay: number; at: number; time: number; path: T.CatmullRomCurve3 | null };
type Flock = { spot: Spot; birds: Bird[] };

/** One pigeon, standing, beak towards +z. limb: 0 body, 1 wing, 2 leg, 3 neck, 4 tail. */
function pigeon() {
  const p: number[] = [], n: number[] = [], c: number[] = [], limb: number[] = [], index: number[] = [];
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, tone: number[], part: number, share: number, side = 0) => { p.push(x, y, z); n.push(nx, ny, nz); c.push(...tone); limb.push(part, share, side); return p.length / 3 - 1; };
  const grey = [0.13, 0.145, 0.18], pale = [0.24, 0.255, 0.3], dark = [0.05, 0.055, 0.07], sheen = [0.05, 0.13, 0.11], violet = [0.13, 0.08, 0.14];
  const spine: [number, number, number, number[], number][] = [[0.105, -0.16, 0.012, dark, 0], [0.112, -0.1, 0.042, pale, 0], [0.122, -0.03, 0.064, pale, 0], [0.138, 0.045, 0.062, grey, 0], [0.168, 0.085, 0.044, violet, 0.5], [0.2, 0.103, 0.033, sheen, 0.9], [0.224, 0.12, 0.029, grey, 1], [0.225, 0.143, 0.014, grey, 1], [0.217, 0.172, 0.002, [0.12, 0.1, 0.1], 1]];
  spine.forEach(([y, z, r, tone, neck], i) => {
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; add(Math.sin(a) * r, y + Math.cos(a) * r, z, Math.sin(a), Math.cos(a), 0, tone, neck ? 3 : 0, neck); }
    if (i) for (let k = 0; k < 8; k++) { const a = (i - 1) * 8 + k, b = (i - 1) * 8 + (k + 1) % 8; index.push(a, b, a + 8, b, b + 8, a + 8); }
  });
  for (const side of [-1, 1]) {
    // Folded, a wing lies along the back. Open, it is drawn from how far out along it a point is.
    const front = [0.07, 0.1, 0.055, -0.06], back = [-0.1, -0.1, -0.1, -0.09], base = p.length / 3;
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) add(0, T.MathUtils.lerp(front[i], back[i], k / 3), 0, 0, 1, 0, k === 3 || i === 3 ? dark : k === 2 && i < 2 ? grey : pale, 1, i / 3, side);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { const q = base + i * 4 + k; index.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); }
    const leg = add(side * 0.022, 0.085, 0, side, 0, 0, [0.4, 0.1, 0.08], 2, 1); add(side * 0.03, 0, 0.004, side, 0, 0, [0.4, 0.1, 0.08], 2, 1); add(side * 0.024, 0, 0.034, side, 0, 0, [0.4, 0.1, 0.08], 2, 1); index.push(leg, leg + 1, leg + 2);
  }
  const tail = add(-0.022, 0.112, -0.12, 0, 1, 0, grey, 4, 0); add(0.022, 0.112, -0.12, 0, 1, 0, grey, 4, 0); add(-0.034, 0.092, -0.25, 0, 1, 0, dark, 4, 1); add(0.034, 0.092, -0.25, 0, 1, 0, dark, 4, 1); index.push(tail, tail + 1, tail + 2, tail + 1, tail + 3, tail + 2);
  const shape = new T.InstancedBufferGeometry();
  for (const [name, data] of [['position', p], ['normal', n], ['tone', c], ['limb', limb]] as const) shape.setAttribute(name, new T.Float32BufferAttribute(data, 3));
  return shape.setIndex(index);
}

export function birds(scene: T.Scene, corners: Corner[], light: Lights, { fine, hall }: { fine: boolean; hall: number }) {
  const clear = (x: number, z: number, room: number) => corners.every(corner => Math.hypot(corner.x - x, corner.z - z) > 3.3 * corner.s + room) && light.lamps.every(lamp => Math.hypot(lamp.x - x, lamp.z - z) > room * 0.7);
  // Open paving first. When the square is full they sit on the grass just outside it.
  const open: Spot[] = [], grass: Spot[] = [];
  for (let i = 0; i < 90; i++) { const a = i * 2.39996, far = Math.sqrt((i + 0.5) / 90) * 0.86, x = Math.sin(a) * ground.rx * far, z = ground.z + Math.cos(a) * ground.rz * far; if (clear(x, z, 2.6) && Math.abs(x) + Math.abs(z - 9) > 6) open.push({ x, y: 0, z, turn: a, long: 1.7, wide: 1.7 }); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + 0.108, x = Math.sin(a) * ground.rx * 1.066, z = ground.z + Math.cos(a) * ground.rz * 1.066; if (z > -40) grass.push({ x, y: 0.16, z, turn: a + Math.PI / 2, long: 1.8, wide: 0.3 }); }
  const roll = Math.random, within = ({ x, z, turn, long, wide }: Spot): [number, number] => { const a = roll() * 6.283, r = Math.sqrt(roll()), along = Math.cos(a) * r * long, over = Math.sin(a) * r * wide; return [x + Math.sin(turn) * along + Math.cos(turn) * over, z + Math.cos(turn) * along - Math.sin(turn) * over]; };
  const flocks: Flock[] = [], start = [...open].sort((a, b) => Math.hypot(a.x - 3, a.z - 1) - Math.hypot(b.x - 3, b.z - 1));
  for (const [i, many] of (fine ? [9, 8, 10, 7] : [7, 6, 6]).entries()) {
    const spot = start[Math.min(start.length - 1, [0, 7, 16, 27][i])]; if (!spot) continue;
    flocks.push({ spot, birds: Array.from({ length: many }, () => { const [x, z] = within(spot), [toX, toZ] = within(spot); return { x, y: spot.y, z, face: roll() * 6.283, toX, toZ, wait: roll() * 4, peck: 0, head: 0, phase: roll() * 9, size: 1.05 + roll() * 0.25, delay: 0, at: 0, time: 1, path: null }; }) });
  }
  const high = fine ? 18 : 10, all = flocks.reduce((sum, { birds: each }) => sum + each.length, 0), total = all + high;
  const shape = pigeon(), page = () => new T.InstancedBufferAttribute(new Float32Array(total * 4), 4).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute, stand = page(), pose = page(), lamp = page();
  shape.setAttribute('stand', stand); shape.setAttribute('pose', pose); shape.setAttribute('lamp', lamp); shape.instanceCount = total;
  const feather = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `attribute vec3 tone, limb; attribute vec4 stand, pose, lamp; varying vec3 vTone, vN, vAt, vLight;
      void main() {
        float open = pose.x; vec3 p = position, n = normal;
        if (limb.x == 1.) {
          float out_ = limb.y, r = .035 + out_ * .31, a = pose.y * (.55 + .75 * out_); vec3 spread = vec3(cos(a) * r, .15 + sin(a) * r, position.y + .01), shut = vec3(.058 - .03 * out_, .165 - .035 * out_ + position.y * .12, .035 - out_ * .17 + position.y * .45);
          p = mix(shut, spread, open); p.x *= limb.z; n = normalize(mix(vec3(limb.z * .8, .6, 0.), vec3(-sin(a) * limb.z, cos(a), 0.), open));
        } else if (limb.x == 2.) p = mix(p, vec3(p.x, .09, -.05), open);
        else if (limb.x == 3.) p += limb.y * mix(vec3(0., 0., pose.w), vec3(0., -.055, .03), open);
        else if (limb.x == 4.) p.x *= 1. + open * limb.y * 1.3;
        // Leaning forward to peck or up into the climb, then over into the turn.
        float c = cos(pose.z), s = sin(pose.z); p.y -= .1; p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); p.y += .1;
        c = cos(stand.w); s = sin(stand.w); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
        vAt = turn * p * lamp.w + stand.xyz; vN = turn * n; vTone = tone; vLight = lamp.rgb; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
      }`,
    fragmentShader: `varying vec3 vTone, vN, vAt, vLight; ${haze} ${thin}
      void main() { if (thin(vAt, 1.8, 3.4)) discard; vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float up = n.y * .5 + .5; vec3 v = normalize(cameraPosition - vAt);
        vec3 light = mix(vec3(.12, .09, .1) + vLight * .3, vec3(.2, .24, .38) + vLight, up) + vec3(.3, .15, .12) * pow(max(1. - abs(dot(n, v)), 0.), 3.);
        gl_FragColor = vec4(hazy(vTone * light * 1.35, vAt), 1.); }`,
  });
  const flying = new T.Mesh(shape, feather); flying.frustumCulled = false; flying.layers.enable(MIRROR); scene.add(flying);
  const under = new T.InstancedBufferGeometry(); under.setAttribute('position', new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); under.setIndex([0, 2, 1, 0, 3, 2]); under.setAttribute('stand', stand); under.instanceCount = all;
  const shade = new T.Mesh(under, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'attribute vec4 stand; varying vec2 q; varying float a; void main() { q = position.xz; float up = max(stand.y - .17, 0.); a = .6 * smoothstep(1.4, 0., up); vec3 at = vec3(stand.x, (stand.y > .1 && stand.y < .17 ? .17 : 0.) + .016, stand.z) + position * vec3(.13, 1., .13) * (1. + up); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }',
    fragmentShader: 'varying vec2 q; varying float a; void main() { gl_FragColor = vec4(0., 0., .01, a * smoothstep(1., .15, length(q))); }',
  }));
  shade.frustumCulled = false; shade.renderOrder = 1; scene.add(shade);

  const lit = nowhere(), at = new T.Vector3(), way = new T.Vector3();
  const put = (i: number, x: number, y: number, z: number, face: number, size: number, open_: number, flap: number, lean: number, head: number, power = 1) => {
    stand.setXYZW(i, x, y, z, face); pose.setXYZW(i, open_, flap, lean, head); light.at(x, z, lit); const near = power / (1 + y * y * 0.03); lamp.setXYZW(i, lit.warm.r * near + lit.holo.r * near * 0.6, lit.warm.g * near + lit.holo.g * near * 0.6, lit.warm.b * near + lit.holo.b * near * 0.6, size);
  };
  /** Up, once round over everybody's heads, and down somewhere quiet. */
  const leave = (flock: Flock, from: { x: number; z: number }, people: Iterable<{ x: number; z: number; hidden: boolean }>) => {
    const busy = [...people].filter(({ hidden }) => !hidden), free = (spots: Spot[]) => spots.filter(spot => Math.hypot(spot.x - flock.spot.x, spot.z - flock.spot.z) > 9 && flocks.every(each => Math.hypot(each.spot.x - spot.x, each.spot.z - spot.z) > 4) && busy.every(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) > (spot.y ? 2.4 : 5.5)));
    const choice = [free(open), free(grass)].find(({ length }) => length) ?? grass, next = choice[Math.floor(roll() * choice.length)]; if (!next) return;
    const { x, z } = flock.spot, out = Math.atan2(x - from.x, z - from.z) + (roll() - 0.5) * 0.8, side = roll() < 0.5 ? -1 : 1, first = Math.atan2(x, z - ground.z), loft = 11 + roll() * 4;
    const round = [0.9, 2.1, 3.1].map(turn => new T.Vector3(Math.sin(first + side * turn) * 21, loft + Math.sin(turn * 2) * 1.5, ground.z + Math.cos(first + side * turn) * 17));
    for (const bird of flock.birds) {
      const loose = () => new T.Vector3((roll() - 0.5) * 3.4, (roll() - 0.5) * 1.8, (roll() - 0.5) * 3.4), [toX, toZ] = within(next), last = round[2], long = Math.hypot(last.x - toX, last.z - toZ) || 1;
      bird.path = new T.CatmullRomCurve3([
        new T.Vector3(bird.x, bird.y, bird.z), new T.Vector3(bird.x + Math.sin(out) * 3.4, 2.6 + roll(), bird.z + Math.cos(out) * 3.4), ...round.map(point => point.clone().add(loose())),
        new T.Vector3(toX + (last.x - toX) / long * 3.6, 2 + roll() * 0.6, toZ + (last.z - toZ) / long * 3.6), new T.Vector3(toX, next.y, toZ),
      ], false, 'centripetal');
      bird.path.arcLengthDivisions = 60; bird.time = bird.path.getLength() / (8.4 + roll()); bird.at = 0; bird.delay = roll() * 0.35 + Math.hypot(bird.x - from.x, bird.z - from.z) * 0.05; bird.wait = 0.4 + roll() * 2; bird.toX = toX; bird.toZ = toZ;
    }
    flock.spot = next;
  };

  let look = 0;
  return {
    step(clock: number, dt: number, people: Map<number, { x: number; z: number; hidden: boolean }>) {
      if ((look -= dt) < 0) {
        look = 0.2;
        for (const flock of flocks) if (flock.birds.every(({ path }) => !path)) for (const someone of people.values()) if (!someone.hidden && Math.hypot(someone.x - flock.spot.x, someone.z - flock.spot.z) < (flock.spot.y ? 1.5 : 3.1)) { leave(flock, someone, people.values()); break; }
      }
      let i = 0;
      for (const { spot, birds: each } of flocks) for (const bird of each) {
        if (bird.path && (bird.delay -= dt) < 0) {
          bird.at = Math.min(1, bird.at + dt / bird.time); const t = bird.at, u = t < 0.08 ? t * t / 0.16 : t > 0.92 ? 1 - (1 - t) ** 2 / 0.16 : t - 0.04, along = T.MathUtils.clamp(u / 0.92, 0, 1);
          bird.path.getPointAt(along, at); bird.path.getTangentAt(Math.min(0.999, along), way);
          const face = Math.atan2(way.x, way.z), turn = Math.atan2(Math.sin(face - bird.face), Math.cos(face - bird.face)); bird.face += turn * (1 - Math.exp(-9 * dt));
          bird.x = at.x; bird.y = at.y; bird.z = at.z; const secs = t * bird.time, left = (1 - t) * bird.time, open_ = Math.min(1, secs * 6, left * 3.2);
          // Hard beats to get up and to stop, long easy ones and a glide in between.
          const hard = Math.max(0, 1 - secs / 1.6, 1 - left / 1.1), glide = hard > 0 ? 0 : T.MathUtils.smoothstep(Math.sin(clock * 0.9 + bird.phase), 0.3, 0.7); bird.phase += dt * (24 + hard * 22);
          put(i++, bird.x, bird.y, bird.z, bird.face, bird.size, open_, T.MathUtils.lerp(Math.sin(bird.phase) * (0.75 + hard * 0.35), 0.16, glide), -Math.atan2(way.y, Math.hypot(way.x, way.z)) * 0.6 - Math.max(0, 1 - left / 0.7) * 0.7, 0);
          if (t >= 1) { bird.path = null; bird.y = spot.y; }
          continue;
        }
        // Three steps, a look round, a peck at nothing.
        const dx = bird.toX - bird.x, dz = bird.toZ - bird.z, away = Math.hypot(dx, dz); let bob = 0, down = 0;
        if ((bird.wait -= dt) < 0) {
          if (away < 0.06) { [bird.toX, bird.toZ] = within(spot); bird.wait = 1 + roll() * 4; bird.peck = roll() < 0.7 ? 1 : 0; }
          else { const face = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(face - bird.face), Math.cos(face - bird.face)); bird.face += turn * (1 - Math.exp(-7 * dt)); if (Math.abs(turn) < 0.6) { const go = Math.min(away, 0.42 * dt); bird.x += dx / away * go; bird.z += dz / away * go; bob = Math.sin(clock * 15 + bird.phase) * 0.014; } }
        } else if (bird.peck) down = Math.max(0, Math.sin(clock * 5.5 + bird.phase * 3)) ** 3 * T.MathUtils.smoothstep(bird.wait, 0.1, 0.5);
        put(i++, bird.x, bird.y, bird.z, bird.face, bird.size, 0, 0, down * 0.95, bob);
      }
      for (let k = 0; k < high; k++) {
        const own = k * 1.7, a = clock * (0.42 + 0.03 * Math.sin(own)) + Math.sin(own * 3) * 0.55, r = 15 + 4 * Math.sin(clock * 0.21 + own), y = 24 + 3 * Math.sin(clock * 0.33 + own * 0.6) + 2 * Math.sin(own * 5);
        put(i++, Math.sin(a) * r, y, hall - 7 + Math.cos(a) * r, a + Math.PI / 2, 1.9, 1, Math.sin(clock * 21 + own * 7) * 0.7 * T.MathUtils.smoothstep(Math.sin(clock * 0.8 + own), -0.5, 0.2) + 0.14, 0, 0, 0.4);
      }
      stand.needsUpdate = pose.needsUpdate = lamp.needsUpdate = true;
    },
  };
}

/** Leaves let go of the trees one by one. */
export function drifting(time: { value: number }, many: number) {
  const seeds = new Float32Array(many * 4), shape = new T.InstancedBufferGeometry();
  for (let i = 0; i < many; i++) { const a = Math.random() * 6.283, far = 0.45 + Math.sqrt(Math.random()) * 0.72; seeds.set([Math.sin(a) * ground.rx * far, ground.z + Math.cos(a) * ground.rz * far, Math.random() * 100, Math.random()], i * 4); }
  shape.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0.16, -1, 0, 0, -1, 0.5, 0.16, -1, -0.5, 0.16, 1, 0, 0, 1, 0.5, 0.16, 1], 3)); shape.setIndex([0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4]); shape.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4)); shape.instanceCount = many;
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { time }, side: T.DoubleSide,
    vertexShader: `uniform float time; attribute vec4 seed; varying vec3 c, at; varying vec2 u;
      mat3 roll(vec3 a) { vec3 s = sin(a), k = cos(a); return mat3(k.y * k.z, k.y * s.z, -s.y, s.x * s.y * k.z - k.x * s.z, s.x * s.y * s.z + k.x * k.z, s.x * k.y, k.x * s.y * k.z + s.x * s.z, k.x * s.y * s.z - s.x * k.z, k.x * k.y); }
      void main() {
        float long_ = 11. + seed.w * 9., t = fract((time + seed.z) / long_), swing = time * (1.1 + seed.w) + seed.z; at = vec3(seed.x, 7.4 * (1. - t), seed.y); u = position.xz;
        at.xz += vec2(sin(swing), cos(swing * .8)) * .7 + vec2(1.6, .7) * t * 2.4; at.y += .18 * sin(swing * 2.);
        float size = .075 * (.8 + seed.w * .5) * smoothstep(0., .06, t) * smoothstep(1., .97, t) * smoothstep(1.2, 3., distance(cameraPosition, at)); vec3 p = roll(vec3(swing * 1.3, swing * .7, sin(swing) * .9)) * position * size + at; vec4 q = viewMatrix * vec4(p, 1.);
        c = mix(vec3(.62, .3, .07), vec3(.75, .52, .12), fract(seed.z * 7.)) * (.45 + .5 * fract(seed.z * 3.)); gl_Position = projectionMatrix * q; }`,
    fragmentShader: `varying vec3 c, at; varying vec2 u; ${haze} void main() { float wide = .43 * pow(max(cos(u.y * 1.52), 0.), .8) * (.86 + .14 * cos(u.y * 26.)), rib = smoothstep(.035, .0, abs(u.x)) + .5 * smoothstep(.1, .0, abs(fract(u.y * 4. - abs(u.x) * 3.) - .5)); if (abs(u.x) > wide) discard; gl_FragColor = vec4(hazy(c * (.8 + .3 * rib), at), 1.); }`,
  }));
  mesh.frustumCulled = false; return mesh;
}
