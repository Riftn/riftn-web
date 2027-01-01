import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { beds, carpet } from './beds';
import { birds, drifting } from './birds';
import { lanterns } from './lanterns';
import { bursts } from './bursts';
import { MIRROR } from './crowd';
import { breath, lay, open, picture, pile, unpacker, unzip, type Count } from './files';
import { finish } from './finish';
import { fireworks } from './fireworks';
import { ACTS, CHESS, drawn, FLOOR, REVUE, ground, heading, lawn, seats, lampsRound, STALLS } from './ground';
import { lightshow } from './lightshow';
import { clock, near, newYear } from './newyear';
import { hologram, signals } from './hologram';
import { benches, indoors, lit as indoorLamps, ROOF } from './indoors';
import { HAZE, lights, nowhere, type Lamp } from './light';
import { grass } from './grass';
import { fallenLeaves } from './leaves';
import { paving } from './paving';
import { fir } from './fir';
import { festive, seasonal, winter } from './season';
import { drifts, snowfall, tracks } from './snow';
import { snowmen } from './snowmen';
import { WITHIN } from './rooms';
import { LAYERS, stone } from './stone';
import { stand } from './stand';
import { flags, strings } from './trimmings';
import { speaking } from './voice';
import { trees, type Kind, type Tree } from './trees';
import type { Corner, Hall } from './wire';

/** rest: draw the reflections only every other time. On rough wet stone nobody can tell. */
export type Quality = { fine: boolean; mirror: number; rest: boolean; samples: number; bloom: number };
type Words = { happy: string; free: string; stage: string; host: string; here: (count: number) => string };
/** few: the same thing in far fewer triangles. */
type Shape = Record<'points' | 'index' | 'few', [number, number, number]>;
type Plan = {
  trees: Tree[]; lamps: [number, number][]; benches: [number, number, number][]; field: [number, number, number, number]; hall: number;
  stone: Shape; props: Record<'lamp' | 'bench', Shape>; floor: { points: number[]; index: number[] }; kinds: Kind[];
};

/** Everything that stands still. tools/square-world builds it and works out how the light falls on it. */
export async function loadWorld(small: boolean, count: Count) {
  const at = (name: string) => count(picture(`/square/world/${small ? 's/' : ''}${name}.webp`));
  const [reader, data, ledges, light, sky, leaves, ...stones] = await Promise.all([unpacker(), count(unzip('/square/world.bin.gz')), winter ? count(unzip('/square/ledges.bin.gz')) : null, at('light'), at('sky'), at('leaves'), ...LAYERS.map(at), ...LAYERS.map(name => at(`${name}-n`))]);
  return { reader, data, ledges, light, sky, leaves, stones };
}

/** Hands the pictures to the graphics card, one at a time. */
export async function hangWorld(renderer: T.WebGLRenderer, { stones, light, sky, leaves, ...rest }: Awaited<ReturnType<typeof loadWorld>>, sharp: number, next: () => void) {
  return {
    ...rest,
    stones: await pile(renderer, stones.slice(0, LAYERS.length), { color: true, repeat: true, sharp, next }), leans: await pile(renderer, stones.slice(LAYERS.length), { color: false, repeat: true, sharp, next }),
    fallen: await lay(renderer, light, false), sky: await lay(renderer, sky, false, { wrapS: T.RepeatWrapping, generateMipmaps: false, minFilter: T.LinearFilter }), leaves: await lay(renderer, leaves, true, { anisotropy: 4 }),
  };
}

const LAMP = new T.Color(1, 0.6, 0.29), TALL = 3.95;

/** every: the corners in the square, and after them the stage inside the Town Hall where the server knows of one. */
export async function world(scene: T.Scene, renderer: T.WebGLRenderer, every: Corner[], quality: Quality, words: Words, { reader, data, ledges, stones, leans, fallen, sky, leaves }: Awaited<ReturnType<typeof hangWorld>>) {
  const corners = every.filter(({ z }) => !indoors(z)), deep = every.length > corners.length, { fine } = quality, { head, part } = open<Plan>(data), plan = { ...head, lamps: lampsRound(head.lamps) }, twice = <O extends T.Object3D>(object: O) => { object.traverse(each => each.layers.enable(MIRROR)); return object; };
  const shared = { stones: { value: stones as T.Texture }, leans: { value: leans as T.Texture }, time: { value: 0 }, clock: { value: new T.Vector2() } };
  const lamps: Lamp[] = plan.lamps.map(([x, z]) => ({ x, y: TALL, z, color: LAMP.clone().multiplyScalar(2.1), reach: 5 }));
  // The lit front of the town hall reaches a good way out over the square.
  lamps.push({ x: 0, y: 8, z: plan.hall + 4, color: LAMP.clone().multiplyScalar(1.8), reach: 14 });
  // Whoever performs has a warm light on their face.
  for (const act of [...Object.values(ACTS), FLOOR, REVUE]) { const turn = heading(act); lamps.push({ x: act.x + Math.sin(turn) * 2.4, y: 3.3, z: act.z + Math.cos(turn) * 2.4, color: LAMP.clone().multiplyScalar(1.5), reach: 1.9 }); }
  if (deep) lamps.push(...indoorLamps());
  const light = lights(lamps, every); scene.background = HAZE;

  // ---------------------------------------------------------------- sky
  const art = { sky: { value: sky }, time: shared.time, deep: { value: 0 } };
  /** rough: for the wet ground, which shows it blurred anyway. */
  const above = (rough: boolean) => new T.Mesh(new T.SphereGeometry(400, 48, 24), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: art,
    vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D sky; uniform float time, deep; varying vec3 p; float h(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
      float crown(float x) { float i = floor(x), f = fract(x); return mix(h(vec2(i, 3.)), h(vec2(i + 1., 3.)), f * f * (3. - 2. * f)); }
      void main() {
        vec3 d = normalize(p); float up = asin(clamp(d.y, -1., 1.)) / 1.5708; vec2 uv = vec2(atan(d.x, -d.z) / 6.28319 + .5, 1. - max(up, .004)); vec3 c = textureLod(sky, uv, 0.).rgb;
        ${rough ? '' : `// Dark sky comes out of a picture file in squares, so it is smoothed there. Bright cloud keeps its edges.
        float soft = 9. * smoothstep(.34, .1, max(c.r, c.g)); if (soft > 0.) { soft += .8; float spin = h(gl_FragCoord.xy * .0137) * 1.571; vec3 sum = c;
        for (int i = 0; i < 8; i++) { float a = spin + float(i) * .7854, r = i % 2 == 0 ? soft : soft * .5; sum += textureLod(sky, uv + vec2(cos(a) / 4096., sin(a) / 1024.) * r, 0.).rgb; } c = sum / 9.; }
        c += (h(gl_FragCoord.xy * .0071 + 3.) - .5) / 200.;`} c *= c * 2.; c = mix(c, c * vec3(.2, .24, .5) + vec3(.004, .006, .02), deep);
        // More trees behind the ones that are really there, so no bright sky shows between their trunks.
        float round_ = atan(d.x, -d.z), hills = .034 + .009 * sin(round_ * 7. + 1.) + .006 * sin(round_ * 17.), tops = crown(round_ * 46.) * .011 + crown(round_ * 131. + 7.) * .006 + crown(round_ * 420.) * .0025;
        float near_ = smoothstep(.0016, -.0016, up - hills - tops), far_ = smoothstep(.002, -.002, up - hills * 1.3 - crown(round_ * 38. + 40.) * .009 - crown(round_ * 190.) * .004);
        c = mix(c, vec3(.075, .055, .082), far_ * .85); c = mix(c, ${seasonal('mix(vec3(.026, .03, .058), vec3(.085, .088, .135), smoothstep(-.012, .004, up - hills - tops) * (.4 + .6 * crown(round_ * 900.)))', 'vec3(.021, .023, .046)')}, near_); c = mix(c, vec3(.07, .056, .075), .55 * exp(-max(up, 0.) * 55.) * near_);
        // The first stars, high up where the cloud is thin. Every row round the sky has whole cells of its own, or they would smear towards the top.
        float row = floor(up * 220.), many = floor(900. * cos((row + .5) / 220. * 1.5708)); vec2 g = vec2(uv.x * many, up * 220.), cell = vec2(floor(g.x), row), f = fract(g) - .5;
        float s = h(cell + 17.), big = h(cell + 5.); big *= big * big; float star = step(.978, s) * smoothstep(.09 + .12 * big, .0, length(f - (vec2(h(cell + 3.), h(cell + 7.)) - .5) * .6)) * (.35 + 2.2 * big) * smoothstep(.22, .6, up) * (.75 + .25 * sin(time * 2. + s * 9000.));
        gl_FragColor = vec4(mix(vec3(${HAZE.toArray().join(',')}), c * .98, smoothstep(-.02, .03, up)) + star * mix(vec3(.75, .6, .5), vec3(.5, .62, .9), fract(s * 700.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  // Last of all that is solid, so it is only worked out where it shows.
  [above(false), above(true)].forEach((dome, i) => { dome.renderOrder = 5; dome.layers.set(i ? MIRROR : 0); scene.add(dome); });

  // ---------------------------------------------------------------- the town hall, the ground, the lamps
  const shape = <G extends T.BufferGeometry>({ points: [at, length, count], index, few }: Shape, geometry: G, rough: G) => {
    const raw = new ArrayBuffer(count * 20); reader.decodeVertexBuffer(new Uint8Array(raw), count, 20, part([at, length]));
    const shorts = new T.InterleavedBuffer(new Int16Array(raw), 10), plain = new T.InterleavedBuffer(new Uint8Array(raw), 20), signed = new T.InterleavedBuffer(new Int8Array(raw), 20);
    geometry.setAttribute('position', new T.InterleavedBufferAttribute(shorts, 3, 0, true)); geometry.setAttribute('mat', new T.InterleavedBufferAttribute(plain, 1, 6)); geometry.setAttribute('normal', new T.InterleavedBufferAttribute(signed, 3, 8, true));
    geometry.setAttribute('face', new T.InterleavedBufferAttribute(shorts, 2, 6, true)); geometry.setAttribute('lit', new T.InterleavedBufferAttribute(plain, 4, 16, true));
    for (const [name, attribute] of Object.entries(geometry.attributes)) rough.setAttribute(name, attribute);
    for (const [each, [from, long, size]] of [[geometry, index], [rough, few]] as const) { const faces = new Uint32Array(size); reader.decodeIndexBuffer(new Uint8Array(faces.buffer), size, 4, part([from, long])); each.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(faces) : faces, 1)); }
    return [geometry, rough];
  };
  await breath();
  const mapped = lightshow(light, plan.hall), marble = stone('hall', shared, light, mapped.uniforms);
  shape(plan.stone, new T.BufferGeometry(), new T.BufferGeometry()).forEach((geometry, i) => { const hall = new T.Mesh(geometry, marble); hall.frustumCulled = false; geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 8, plan.hall), 60); if (i) hall.layers.set(MIRROR); scene.add(hall); }); scene.add(twice(mapped.beams));
  if (ledges) { const caps = new T.Mesh(drifts(ledges), marble); caps.frustumCulled = false; scene.add(twice(caps)); }
  const voice = speaking(every, light.tints), where = { value: new T.Vector4(plan.field[0], plan.field[2], plan.field[1] - plan.field[0], plan.field[3] - plan.field[2]) }, floor = paving(shared, light, { shape: plan.floor, fallen, field: plan.field, carpet: carpet(plan.kinds, plan.trees, plan.field), mirror: quality.mirror, rest: quality.rest, voice: voice.uniforms }); scene.add(floor.mesh);
  await breath();
  scene.add(fallenLeaves(light, corners, { fallen: { value: fallen }, field: where, kinds: plan.kinds, wood: plan.trees, fine }));
  const rise = lawn, lit = nowhere();
  const spread = (name: 'lamp' | 'bench', places: number[][], own: number) => {
    const stand = new Float32Array(places.length * 4), warm = new Float32Array(places.length * 3);
    places.forEach(([x, z, turn = Math.atan2(-x, ground.z - z)], i) => { stand.set([x, rise(x, z) + (name === 'lamp' ? 0.14 : 0), z, turn], i * 4); light.at(x, z, lit); warm.set([0.05 + lit.warm.r * 0.8 + own, 0.06 + lit.warm.g * 0.8 + own * 0.6, 0.12 + lit.warm.b * 0.8 + own * 0.3], i * 3); });
    // Up close in full, from afar and in the wet ground in few triangles.
    const [close, rough] = shape(plan.props[name], new T.InstancedBufferGeometry(), new T.InstancedBufferGeometry()).map(geometry => {
      const at = new T.InstancedBufferAttribute(stand.slice(), 4), glow = new T.InstancedBufferAttribute(warm.slice(), 3); geometry.setAttribute('stand', at); geometry.setAttribute('warm', glow);
      const mesh = new T.Mesh(geometry, props); mesh.frustumCulled = false; scene.add(twice(mesh));
      return (wanted: number[]) => { wanted.forEach((from, to) => { at.array.set(stand.subarray(from * 4, from * 4 + 4), to * 4); glow.array.set(warm.subarray(from * 3, from * 3 + 3), to * 3); }); at.needsUpdate = glow.needsUpdate = true; geometry.instanceCount = wanted.length; mesh.visible = wanted.length > 0; };
    });
    return (x: number, z: number) => { const near = (i: number) => Math.hypot(stand[i * 4] - x, stand[i * 4 + 2] - z) < (fine ? 17 : 11), all = places.map((_, i) => i); close(all.filter(near)); rough(all.filter(i => !near(i))); };
  };
  await breath();
  const props = stone('prop', shared, light); const sorts = [spread('lamp', plan.lamps, 0.25), spread('bench', plan.benches, 0)], sorted = new T.Vector2(1e6, 0);
  await breath();
  const wood = trees(scene, shared, light, { kinds: plan.kinds, wood: plan.trees, leaves, fine });

  await breath();
  const blades = grass(scene, shared, light, { fallen, field: where, wood: plan.trees, fine }), flowers = beds(scene, light, plan.benches, { fallen, field: where, fine });

  // ---------------------------------------------------------------- light in the air
  const HIGH = { value: 700 };
  const glows: number[] = [], colors: number[] = [], add = (x: number, y: number, z: number, size: number, color: T.Color, power: number) => { glows.push(x, y, z, size); colors.push(color.r * power, color.g * power, color.b * power); };
  for (const [x, z] of plan.lamps) { add(x, TALL + rise(x, z) + 0.1, z, 1.5, LAMP, 0.55); add(x, TALL + rise(x, z) - 0.6, z, 6, LAMP, 0.055); }
  for (const [x, y, z, size, turn, near] of plan.trees) if (near) add(x + Math.cos(turn) * 0.5 * size + Math.sin(turn) * 0.5 * size, y + 0.22, z - Math.sin(turn) * 0.5 * size + Math.cos(turn) * 0.5 * size, 1.1, LAMP, 0.4);
  if (winter) scene.add(snowmen(light, plan.benches, [...plan.lamps, ...plan.trees.map(([x, , z]) => [x, z]), ...[...Object.values(ACTS), ...Object.values(STALLS), CHESS].map(({ x, z, room }) => [x, z, room + 0.9])], fine));
  const pine = festive ? fir(shared.time, HIGH, light, mapped.uniforms.show, drawn(plan.floor), fine) : null;
  if (pine) {
    // Nobody can tell a present in a puddle, so those are not in the mirror.
    scene.add(twice(pine.mesh)); pine.trim.layers.disable(MIRROR); add(pine.base.x, pine.base.y + 6, pine.base.z + 1, 17, LAMP, 0.075);
    for (const { x, y, z, tub } of pine.tops) add(x, y, z, tub ? 1.8 : 5.5, LAMP, tub ? 0.3 : 0.42);
  }
  { const { x, z } = ACTS.magician, turn = heading(ACTS.magician); add(x - Math.sin(turn) * 0.7, 2.5, z - Math.cos(turn) * 0.7, 5, LAMP, 0.1); }
  add(0, 7, plan.hall + 7, 44, LAMP, 0.05); add(0, 27, plan.hall - 5, 20, LAMP, 0.07); add(0, 4.4, plan.hall + 2, 9, LAMP, 0.16);
  const halo = new T.ShaderMaterial({
    uniforms: { high: HIGH }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'uniform float high; attribute float size; attribute vec3 color; varying vec3 c; void main() { vec4 q = viewMatrix * vec4(position, 1.); q.xyz *= 1. - min(size * .35 / max(-q.z, .1), .3); gl_Position = projectionMatrix * q; float r = high * size * projectionMatrix[1][1] * .5 / -q.z; gl_PointSize = min(r, 900.); c = color * smoothstep(1., 4., -q.z); }',
    fragmentShader: 'varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2., f = max(0., 1. - d); gl_FragColor = vec4(c * (f * f * f + .5 * exp(-d * d * 22.) * f), 1.); }',
  });
  // The wet ground only shows the small ones. The wide, faint ones would be lost in it.
  for (const wide of [false, true]) {
    const some = colors.flatMap((_, i) => i % 3 || glows[i / 3 * 4 + 3] > 5 !== wide ? [] : [i / 3]), air = new T.BufferGeometry(); air.setAttribute('position', new T.Float32BufferAttribute(some.flatMap(i => glows.slice(i * 4, i * 4 + 3)), 3)); air.setAttribute('size', new T.Float32BufferAttribute(some.map(i => glows[i * 4 + 3]), 1)); air.setAttribute('color', new T.Float32BufferAttribute(some.flatMap(i => colors.slice(i * 3, i * 3 + 3)), 3));
    const haloes = new T.Points(air, halo); haloes.frustumCulled = false; haloes.renderOrder = 8; scene.add(wide ? haloes : twice(haloes));
  }
  const bulbs = strings(plan.lamps, rise, shared.time); bulbs.forEach(each => scene.add(twice(each)));
  scene.add(twice(flags(shared.time, plan.hall + 12.4)));
  await breath();
  const flights = birds(scene, corners, light, { fine, hall: plan.hall }); if (!winter) scene.add(drifting(shared.time, fine ? 90 : 45));
  const prints = winter ? tracks(shared.time, light, fine ? 1400 : 600) : null; if (prints) scene.add(prints.mesh, snowfall(shared.time, halo.uniforms.high, light, { fallen: { value: fallen }, field: where }, fine ? 6000 : 2200));
  scene.add(twice(lanterns(shared.time, halo.uniforms.high, fine ? 150 : 90)));
  const show = fireworks(shared.time, halo.uniforms.high, light, { fine, hall: plan.hall, now: clock() }); scene.add(twice(show.points));
  const eve = near(clock()) ? newYear(shared.time, halo.uniforms.high, { fine, hall: plan.hall, wish: words.happy }) : null; if (eve) { art.deep.value = 1; scene.add(twice(eve.group)); }
  const booth = stand(shared.time, halo.uniforms.high, light, fine); scene.add(twice(booth.group));
  await breath();
  const cheers = bursts(scene, shared.time, halo.uniforms.high); cheers.points.layers.enable(WITHIN);
  if (deep) for (const side of [-1, 1]) {
    // The way in from the terraces, in the wall of the tower.
    const way = new T.Group(), part = (w: number, h: number, d: number, x: number, y: number, z: number, color: T.Color) => { const one = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color })); one.position.set(x, y, z); way.add(one); };
    part(0.04, 2.3, 1.2, 0, 1.15, 0, new T.Color(2.6, 1.55, 0.72)); for (const z of [-0.66, 0.66]) part(0.16, 2.44, 0.14, 0, 1.22, z, new T.Color(0.11, 0.075, 0.055)); part(0.16, 0.16, 1.46, 0, 2.42, 0, new T.Color(0.13, 0.09, 0.065)); for (const z of [-0.2, 0.2]) part(0.06, 2.3, 0.05, 0.01, 1.15, z * 3 / 2 - Math.sign(z) * 0.1, new T.Color(0.1, 0.06, 0.04));
    way.position.set(side * 15.3, ROOF, -61.4); scene.add(way);
    // The roof you stand on: slabs with what the evening leaves on them, and the light from the door.
    const art = document.createElement('canvas'), k = art.getContext('2d')!; art.width = art.height = 512; k.fillStyle = winter ? '#6d7697' : '#353848'; k.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { k.fillStyle = i % 2 ? '#ffffff0d' : '#0b102010'; const r = 3 + Math.random() * 22; k.beginPath(); k.arc(Math.random() * 512, Math.random() * 512, r, 0, 6.3); k.fill(); }
    k.strokeStyle = winter ? '#39415f66' : '#14161fcc'; k.lineWidth = 2; for (let i = 1; i < 10; i++) { k.beginPath(); k.moveTo(i * 51.2, 0); k.lineTo(i * 51.2, 512); k.moveTo(0, i * 51.2); k.lineTo(512, i * 51.2); k.stroke(); }
    const edge = side > 0 ? 0 : 512, glow = k.createRadialGradient(edge, 370, 10, edge, 370, 250); glow.addColorStop(0, '#ffb46ae0'); glow.addColorStop(0.4, '#ff9a4a50'); glow.addColorStop(1, '#ff9a4a00'); k.fillStyle = glow; k.fillRect(0, 0, 512, 512);
    const map = new T.CanvasTexture(art); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
    const roof = new T.Mesh(new T.PlaneGeometry(10.4, 9).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, fog: false })); roof.position.set(side * 20.4, ROOF - 0.01, -63.4); scene.add(roof);
  }
  // Fireflies over the grass, and dust that catches the lamps.
  const sparks = new Float32Array((fine ? 260 : 110) * 4); for (let i = 0; i < sparks.length; i += 4) { const a = Math.random() * 6.283, far = i % 12 ? 1.05 + Math.random() * 0.4 : Math.sqrt(Math.random()); sparks.set([Math.sin(a) * ground.rx * far, 0.4 + Math.random() * 3, ground.z + Math.cos(a) * ground.rz * far, Math.random() * 100], i); }
  const flies = new T.BufferGeometry(); flies.setAttribute('position', new T.BufferAttribute(sparks.filter((_, i) => i % 4 < 3), 3)); flies.setAttribute('seed', new T.BufferAttribute(sparks.filter((_, i) => i % 4 === 3), 1));
  const fly = new T.ShaderMaterial({
    uniforms: { high: halo.uniforms.high, time: shared.time }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'uniform float high, time; attribute float seed; varying float a; void main() { vec3 p = position + vec3(sin(time * .31 + seed), sin(time * .47 + seed * 2.) * .5, cos(time * .27 + seed * 3.)) * 1.6; vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; float r = high * .05 / -q.z; gl_PointSize = clamp(r, 1.5, 16.); a = pow(max(.5 + .5 * sin(time * (.6 + fract(seed) * .7) + seed * 9.), 0.), 4.) * min(1., r); }',
    fragmentShader: 'varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1.5, 1.25, .4) * 2. * a * exp(-d * d * 7.), 1.); }',
  });
  const swarm = new T.Points(flies, fly); swarm.frustumCulled = false; swarm.renderOrder = 8; if (!winter) scene.add(swarm);

  // ---------------------------------------------------------------- the corners
  const daisStone = stone('corner', shared, light, { fallen: { value: fallen }, field: where, ...voice.uniforms });
  /** Three round steps with light under each lip, and the ring the hologram rises from. */
  const dais = (tint: T.Color) => {
    const p: number[] = [], n: number[] = [], uv: number[] = [], mat: number[] = [], lamp: number[] = [], index: number[] = [], seg = fine ? 96 : 56;
    const band = (r0: number, y0: number, r1: number, y1: number, kind: number, power = 0) => {
      const base = p.length / 3, slope = Math.hypot(r1 - r0, y1 - y0), out = (y1 - y0) / slope, up = (r0 - r1) / slope, k = Math.sqrt(Math.max(tint.r, tint.g, tint.b) * power / 8), most = Math.max(tint.r, tint.g, tint.b);
      for (let i = 0; i <= seg; i++) for (const [r, y, v] of [[r0, y0, 0], [r1, y1, slope]]) {
        const a = i / seg * Math.PI * 2; p.push(Math.sin(a) * r, y, Math.cos(a) * r); n.push(Math.sin(a) * out, up, Math.cos(a) * out);
        uv.push(...(up > 0.7 ? [Math.sin(a) * r, Math.cos(a) * r] : [a * 2.6, y + v * 0.01])); mat.push(kind === 21 && v ? 20 : kind); lamp.push(tint.r / most, tint.g / most, tint.b / most, k);
      }
      for (let i = 0; i < seg; i++) { const q = base + i * 2; index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    };
    for (let q = 0; q < 3; q++) {
      const r = 2.95 - q * 0.36, y = q * 0.17;
      band(r - 0.06, y, r - 0.06, y + 0.09, 2); band(r - 0.055, y + 0.09, r - 0.055, y + 0.125, 21, 2.6); band(r - 0.06, y + 0.125, r, y + 0.13, 1); band(r, y + 0.13, r, y + 0.165, 1); band(r, y + 0.165, r - 0.01, y + 0.17, 1); band(r - 0.01, y + 0.17, q < 2 ? r - 0.42 : 1.62, y + 0.17, 2);
    }
    band(1.62, 0.51, 1.6, 0.53, 8); band(1.6, 0.53, 1.5, 0.53, 8); band(1.5, 0.53, 1.46, 0.5, 20, 5); band(1.46, 0.5, 0.92, 0.5, 5); band(0.92, 0.5, 0.88, 0.515, 20, 4); band(0.88, 0.515, 0.001, 0.515, 5);
    const geometry = new T.BufferGeometry(); for (const [name, data_, size] of [['position', p, 3], ['normal', n, 3], ['face', uv, 2], ['mat', mat, 1], ['lit', lamp, 4]] as const) geometry.setAttribute(name, new T.Float32BufferAttribute(data_, size));
    geometry.setIndex(index); return geometry;
  };
  const sheets = new T.PlaneGeometry(4.9, 1.05);
  const steps: T.BufferGeometry[] = [], beams = signals(corners.map(corner => corner.tint)); scene.add(twice(beams.ray.mesh), twice(beams.mic.mesh));
  /** For what stands inside, and is only drawn there. */
  const kept = <O extends T.Object3D>(object: O) => { object.traverse(each => each.layers.set(WITHIN)); return object; };
  const raise = (corner: Corner, i: number) => {
    const inner = indoors(corner.z), put = inner ? kept : twice, rays = inner ? signals([corner.tint]) : beams; if (inner) scene.add(kept(rays.ray.mesh), kept(rays.mic.mesh));
    const stage = new T.Group(); stage.position.set(corner.x, 0, corner.z); stage.rotation.y = heading(corner); stage.scale.setScalar(corner.s); scene.add(stage);
    stage.updateMatrixWorld(); const base = dais(light.tints[i]).applyMatrix4(stage.matrixWorld); if (inner) { const one = new T.Mesh(base, daisStone); one.frustumCulled = false; scene.add(kept(one)); } else steps.push(base);
    const art = document.createElement('canvas'); art.width = fine ? 1400 : 1000; art.height = art.width * 3 / 14; const map = new T.CanvasTexture(art); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
    const board = new T.Mesh(sheets, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, color: new T.Color(1.35, 1.4, 1.5) }));
    board.renderOrder = 9; board.scale.setScalar(corner.s); scene.add(put(board));
    const holo = hologram(stage, corner.tint, fine, rays, inner ? 0 : i); put(holo.root); put(holo.ring);
    return { stage, inner, board, map, art, holo, hall: null as Hall | null, open: 1, drawn: '', lamp: light.places[i], corner };
  };
  const stages: ReturnType<typeof raise>[] = [];
  for (const [i, corner] of every.entries()) { stages.push(raise(corner, i)); await breath(); }
  const daises = new T.Mesh(mergeGeometries(steps), daisStone); daises.frustumCulled = false; scene.add(twice(daises)); steps.forEach(step => step.dispose());
  const write = (index: number) => {
    const { map, art, hall: here, corner, drawn, inner } = stages[index], top = here ? here.title : inner ? words.stage : words.free, below = here ? `${here.name}   ${words.here(here.here)}` : words.host;
    if (drawn === top + below) return;
    stages[index].drawn = top + below;
    const k = art.getContext('2d')!, w = art.width / 1400;
    k.setTransform(w, 0, 0, w, 0, 0); k.clearRect(0, 0, 1400, 300); k.textBaseline = 'middle'; k.textAlign = 'center'; k.shadowColor = corner.tint;
    k.font = '800 104px Manrope, system-ui'; k.shadowBlur = 34; k.fillStyle = '#fff'; k.fillText(top, 700, 110, 1360);
    k.font = '600 62px Manrope, system-ui'; k.shadowBlur = 12; k.fillStyle = '#e3ebff'; k.fillText(below, 700, 226, 1360);
    map.needsUpdate = true;
  };
  stages.forEach((_, i) => write(i));
  void document.fonts?.load('800 104px Manrope').then(() => stages.forEach((stage, i) => { stage.drawn = ''; write(i); })).catch(() => undefined);
  await breath();
  const film = finish(renderer, quality), eye = new T.Vector3(); let met = false, tuneful = true, thump: number | null = null;

  return {
    light, twice, surfaces: shared, deep, warm: film.warm, high: halo.uniforms.high, time: shared.time, corner: daisStone, stages, seats: [...seats(plan.benches, corners), ...deep ? benches() : []], birds: flights, burst: cheers.send, hear: show.hear, voice: voice.hear, said: voice.uniforms, show: mapped, prints,
    /** Whether the music stand is playing. */
    music(yes: boolean) { tuneful = yes; },
    /** How hard its music hits right now. */
    thump(hit: number | null) { thump = hit; },
    /** Who is hosting where. */
    halls(halls: (Hall | null)[]) {
      stages.forEach((stage, i) => { const fresh = met && !stage.hall && halls[i]; stage.hall = halls[i] ?? null; stage.holo.on = !!stage.hall; write(i); if (fresh) show.greet(stage.corner.tint); }); met = true;
    },
    tick(time: number, dt: number, camera: T.PerspectiveCamera, pixels: number, over = -1) {
      shared.time.value = time; cheers.step(); voice.step(dt); const now = new Date(clock()); booth.step(now.getTime(), tuneful, thump); eve?.step(now.getTime(), camera.aspect < 1); show.step(now.getTime()); mapped.step(now.getTime(), dt, stages.some(stage => stage.hall && !stage.inner), eve?.dark); const minutes = now.getMinutes() + now.getSeconds() / 60;
      shared.clock.value.set((now.getHours() % 12 + minutes / 60) * Math.PI / 6, minutes * Math.PI / 30);
      wood.pixels(pixels); halo.uniforms.high.value = pixels; eye.setFromMatrixPosition(camera.matrixWorld); wood.see(camera, eye); blades.see(eye); flowers.see(eye);
      if (Math.hypot(eye.x - sorted.x, eye.z - sorted.y) > 1.5) { sorted.set(eye.x, eye.z); sorts.forEach(sort => sort(eye.x, eye.z)); }
      for (const [i, stage] of stages.entries()) {
        stage.open += ((stage.hall ? 0 : 1) - stage.open) * (1 - Math.exp(-3 * dt));
        const { open: free, corner, board, inner } = stage;
        board.position.set(corner.x, T.MathUtils.lerp(7.9, (inner ? 6 : 5.5) + Math.sin(time * 0.7 + corner.x) * 0.06, free) * corner.s, corner.z); board.rotation.y = Math.atan2(eye.x - corner.x, eye.z - corner.z);
        board.material.opacity = T.MathUtils.smoothstep(eye.distanceTo(board.position), 4, 9) * (1 - free * (eve?.alone ?? 0)) * (1 - 0.85 * free * T.MathUtils.smoothstep(Math.hypot(eye.x - corner.x, eye.z - corner.z), 16, 34));
        const loud = stage.corner === every[voice.corner] ? voice.loud : 0;
        stage.lamp.w = T.MathUtils.lerp(1, 0.16, free) * (1 + 0.18 * loud); stage.holo.tick(time, dt, pixels, free, loud, i === over);
      }
    },
    draw(camera: T.PerspectiveCamera, time: number) { if (!indoors(camera.position.z)) floor.reflect(renderer, scene, camera, time); film.render(scene, camera, time); },
    ready: (camera: T.PerspectiveCamera, next: (share: number) => void) => film.ready(scene, camera, next),
    /** The reflections and the glow, for as long as the device can keep up with them. */
    shine(mirror: boolean, glow: boolean) { floor.shine(mirror); film.shine(glow); },
    dispose() { show.dispose(); floor.dispose(); film.dispose(); fallen.dispose(); shared.stones.value.dispose(); shared.leans.value.dispose(); stages.forEach(({ holo }) => holo.dispose()); },
  };
}
