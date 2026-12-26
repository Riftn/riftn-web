import * as T from 'three';
import { airy } from './kit';
import { cityJoins, show } from './lightshow';

const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.3) * 43758.5453; return s - Math.floor(s); };
/** Air between you and the city: teal where the lights shine into it, thicker down in the streets. */
const haze = `vec3 air(vec3 colour, float far, float y) {
  float thick = 1. - exp(-far * (.0045 + .012 * smoothstep(4., -26., y)));
  vec3 mist = mix(vec3(.006, .030, .046), vec3(.018, .085, .100), smoothstep(6., -16., y)) + vec3(.10, .052, .018) * smoothstep(-14., -44., y);
  return mix(colour, mist, thick);
}`;

type Block = { x: number; z: number; w: number; d: number; top: number; turn: number; seed: number; crown: number };
/** Towers all round the building, nearest first. Most stand on a wider base, and a few carry a slim top. */
function plan(compact: boolean) {
  const blocks: Block[] = [], taken: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < 900 && taken.length < (compact ? 64 : 118); i++) {
    const angle = i * 2.39996 + hash(i) * 0.7, far = 31 + 96 * hash(i + 300) ** 1.25, x = Math.sin(angle) * far, z = -Math.cos(angle) * far;
    const w = 5 + hash(i + 40) * 6.5, d = 5 + hash(i + 80) * 6.5, r = Math.hypot(w, d) / 2 + 0.8;
    if (taken.some(other => Math.hypot(other.x - x, other.z - z) < other.r + r)) continue;
    taken.push({ x, z, r });
    // Low close by, so the view stays open, with a landmark here and there.
    const tall = hash(i + 120), top = -9 + (far - 30) * 0.075 + tall * 7 + (tall > 0.8 ? 7 + hash(i + 9) * 9 : 0), turn = Math.round(hash(i + 160) * 3) * 0.26 - 0.3, seed = 1 + hash(i + 200) * 90;
    const crown = hash(i + 240) < 0.55 ? 1 + Math.floor(hash(i + 260) * 3) : 0;
    blocks.push({ x, z, w, d, top, turn, seed, crown });
    if (tall > 0.35) blocks.push({ x, z, w: w * 1.18, d: d * 1.18, top: top - 4 - hash(i + 280) * 7, turn, seed: seed + 3, crown: 0 });
    if (tall > 0.72) blocks.push({ x, z, w: w * 0.62, d: d * 0.62, top: top + 1.6 + hash(i + 320) * 2.4, turn, seed: seed + 7, crown });
  }
  return blocks.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
}

const GROUND = -46;
function towers(blocks: Block[], snowy: boolean) {
  const box = new T.BoxGeometry(1, 1, 1), look = new Float32Array(blocks.length * 4), pose = new T.Object3D();
  const material = new T.ShaderMaterial({
    uniforms: { party: show.party, beat: show.beat, swing: show.swing, one: show.one, two: show.two, act: show.act },
    vertexShader: `attribute vec4 look; varying vec3 spot, face; varying vec2 wall; varying float reach, top, far; flat varying vec2 seeds;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec4 stands = modelMatrix * instanceMatrix * vec4(position, 1.); spot = stands.xyz;
        face = normalize(mat3(instanceMatrix) * (normal / (size * size))); bool side = abs(normal.x) > .5;
        reach = side ? size.z : size.x; wall = vec2((side ? position.z : position.x) * reach, stands.y); top = look.x - stands.y; seeds = look.yz;
        vec4 seen = viewMatrix * stands; far = length(seen.xyz); gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `uniform float party, beat, swing, act; uniform vec3 one, two; varying vec3 spot, face; varying vec2 wall; varying float reach, top, far; flat varying vec2 seeds;
      float rnd(vec2 p) { p = fract(p * vec2(.1031, .1030) + seeds.x * .0137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.); }
      ${haze}
      void main() {
        float kind = seeds.y, warm = step(.42, fract(seeds.x * 7.13));
        vec3 eye = normalize(cameraPosition - spot); float glance = pow(clamp(1. - abs(dot(eye, face)), 0., 1.), 3.);
        vec3 colour = vec3(.0035, .0085, .0125) + vec3(.012, .045, .06) * glance;
        if (face.y > .5) { colour = ${snowy ? 'vec3(.15, .20, .27)' : 'vec3(.004, .009, .013)'}; }
        else {
          // Windows in rows. Offices light up in runs, and a floor here and there is dark.
          vec2 pane = vec2(mix(.46, .74, fract(seeds.x * 3.7)), mix(.78, 1.02, fract(seeds.x * 5.1))), grid = wall / pane, wide = max(fwidth(grid), vec2(1e-4)), cell = floor(grid), at = fract(grid);
          float run = rnd(vec2(floor(cell.x / mix(3., 7., fract(seeds.x * 2.3))), cell.y)), here = rnd(cell + 71.), storey = rnd(vec2(3., cell.y));
          float busy = mix(.24, .52, fract(seeds.x * 11.7)), lit = step(run, busy) * step(.16, here) * step(.12, storey) + step(.955, here) * .8;
          float soft = smoothstep(.95, .28, max(wide.x, wide.y));
          vec2 edge = smoothstep(vec2(.07, .16) - wide, vec2(.07, .16) + wide, at) * smoothstep(vec2(.07, .13) - wide, vec2(.07, .13) + wide, 1. - at);
          // Brighter at the ceiling, with desks and people as darker shapes at the bottom.
          float room = mix(.45, 1.15, smoothstep(.1, .9, at.y)) * (1. - .55 * step(at.y, .2 + .34 * rnd(floor(vec2(grid.x * 4., cell.y)) + 9.)));
          vec3 lamp = mix(vec3(.42, .78, .86), mix(vec3(1., .60, .24), vec3(1., .80, .50), rnd(cell + 13.)), step(rnd(vec2(cell.y, floor(cell.x / 5.)) + 5.), mix(.22, .93, warm)));
          float glow = lit * (.35 + .75 * here); vec3 inside = lamp * mix(busy * .24, glow * edge.x * edge.y * room, soft);
          // The city at a party: whole towers on and off, a wave, a meter that jumps, or left and right in turn.
          float column = floor(atan(spot.x, -spot.z) * 7.3 + seeds.x), tick = floor(beat), on;
          if (act < .5) on = step(.48, fract(sin((column + tick * 7.3) * 91.7) * 43758.5));
          else if (act < 1.5) on = step(mod(column - tick * 3., 9.), 3.5);
          else if (act < 2.5) on = step(spot.y, -16. + 26. * fract(sin((column + tick * 5.1) * 91.7) * 43758.5));
          else on = mod(column + tick, 2.);
          vec3 paint = mix(one, two, step(.5, fract(seeds.x * 9.1))); float fall = 1. - fract(beat) * .4;
          vec3 lively = inside * mix(1. - .8 * swing, 1.6, on) + paint * mix(.12, max(lit, .35) * edge.x * edge.y * .8, soft) * on * fall;
          colour += mix(inside, lively, party) * 1.25;
          // Fins between the windows catch the glow of the streets.
          colour += vec3(.010, .020, .024) * (1. - edge.x) * soft + vec3(.05, .026, .010) * smoothstep(-16., -44., spot.y);
          float line = fwidth(wall.y) + .001, rim = smoothstep(.17 + line, .17, top) * step(.5, kind), side = reach * .5 - abs(wall.x), slim = fwidth(wall.x) + .001;
          vec3 neon = kind < 1.5 ? vec3(.10, .95, 1.) : kind < 2.5 ? vec3(1., .56, .20) : vec3(.62, .78, 1.); neon = mix(neon, paint * 1.6, party * on);
          float edges = kind > .5 && fract(seeds.x * 13.3) < .34 ? smoothstep(.10 + slim, .10, side) * min(1., .10 / slim) : 0.;
          colour += neon * (rim * 1.25 + edges * .95) + neon * .10 * smoothstep(3.2, 0., top) * step(.5, kind);
        }
        gl_FragColor = vec4(air(colour, far, spot.y), 1.);
      }`,
  });
  const mesh = new T.InstancedMesh(box, material, blocks.length);
  blocks.forEach(({ x, z, w, d, top, turn, seed, crown }, i) => {
    pose.position.set(x, (top + GROUND) / 2, z); pose.scale.set(w, top - GROUND, d); pose.rotation.y = turn; pose.updateMatrix(); mesh.setMatrixAt(i, pose.matrix);
    look.set([top, seed, crown, 0], i * 4);
  });
  box.setAttribute('look', new T.InstancedBufferAttribute(look, 4)); mesh.frustumCulled = false; mesh.renderOrder = 4;
  return mesh;
}

/** The moon, worked out once: old dark seas, bright highlands, and craters that catch the light from the side. */
function moon() {
  const size = 512, canvas = document.createElement('canvas'), g = canvas.getContext('2d')!; canvas.width = canvas.height = size;
  const high = new Float32Array(size * size), pale = new Float32Array(size * size).fill(1);
  const table = Float32Array.from({ length: 4096 }, (_, i) => hash(i)), cell = (x: number, y: number) => table[(x * 71 + y * 1543) & 4095], smooth = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j); return (cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v) + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size; let rough = 0;
    for (let k = 0, f = 9, a = 0.5; k < 5; k++, f *= 2.1, a *= 0.55) rough += noise(u * f + k * 7, v * f) * a;
    const sea = noise(u * 3.1 + 26, v * 3.1 + 5.2) * 0.62 + noise(u * 6.4 + 9, v * 6.4) * 0.26 + rough * 0.16;
    high[y * size + x] = rough * 5; pale[y * size + x] = 0.98 - 0.52 * smooth(Math.min(1, Math.max(0, (sea - 0.47) / 0.16))) + (rough - 0.5) * 0.24;
  }
  for (let i = 0; i < 420; i++) {
    const r = 2.2 + 26 * hash(i + 500) ** 7, cx = hash(i + 510) * size, cy = hash(i + 950) * size, fresh = hash(i + 700) > 0.94, wide = fresh ? r * 5 + 24 : r * 1.5;
    for (let y = Math.max(0, Math.floor(cy - wide)); y < Math.min(size, cy + wide); y++) for (let x = Math.max(0, Math.floor(cx - wide)); x < Math.min(size, cx + wide); x++) {
      const away = Math.hypot(x - cx, y - cy) / r, at = y * size + x;
      if (away < 1.5) high[at] += r * 0.24 * (away < 1 ? away * away * 1.5 - 1 : Math.max(0, 1 - (away - 1) * 2) * 0.5);
      // A young crater threw bright dust far around it.
      if (fresh && away * r < wide) pale[at] += 0.34 * (1 - away * r / wide) ** 2 * (0.4 + 0.6 * Math.abs(Math.sin(Math.atan2(y - cy, x - cx) * 7 + i)));
    }
  }
  const image = g.createImageData(size, size), light = new T.Vector3(-0.52, 0.34, 0.78).normalize(), n = new T.Vector3();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + 0.5) / size * 2 - 1, v = 1 - (y + 0.5) / size * 2, inside = 1 - u * u - v * v, at = y * size + x;
    if (inside <= 0) continue;
    const dx = high[y * size + Math.min(size - 1, x + 1)] - high[y * size + Math.max(0, x - 1)], dy = high[Math.max(0, y - 1) * size + x] - high[Math.min(size - 1, y + 1) * size + x];
    n.set(u - dx * 0.26, v - dy * 0.26, Math.sqrt(inside)).normalize();
    const shine = Math.max(0, n.dot(light)) ** 0.72 * Math.min(1.12, pale[at]), edge = Math.min(1, (1 - Math.sqrt(u * u + v * v)) * size / 3);
    image.data.set([Math.min(255, 250 * shine + 4), Math.min(255, 246 * shine + 6), Math.min(255, 236 * shine + 12), 255 * edge], at * 4);
  }
  g.putImageData(image, 0, 0);
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

/** Night over the city: stars, a big moon above the wall, and thin clouds that drift past it with the city's light under them. */
function heavens(compact: boolean) {
  const uniforms = { time: { value: 0 }, moon: { value: moon() }, party: show.party, one: show.one, two: show.two, beat: show.beat };
  const material = new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time, party, beat; uniform vec3 one, two; uniform sampler2D moon; varying vec3 way;
      float rnd(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
      float cloud(vec2 p) { float sum = 0., much = .5; for (int i = 0; i < ${compact ? 3 : 5}; i++) { sum += soft(p) * much; p = p * 2.03 + vec2(1.7, 9.2); much *= .5; } return sum; }
      void main() {
        vec3 d = normalize(way); float up = max(d.y, 0.);
        vec3 colour = mix(vec3(.007, .026, .046), vec3(.0012, .0032, .0105), smoothstep(0., .5, up)) + vec3(.050, .026, .012) * exp(-up * 9.);
        // Clouds lie in a flat layer, so they close up towards the horizon.
        vec2 sheet = d.xz / (up + .16); float thin = cloud(sheet * 1.05 + vec2(time * .010, time * .004)), veil = smoothstep(.40, .78, thin) * smoothstep(.015, .16, up);
        vec3 centre = normalize(vec3(.055, .375, -1.)), across = normalize(cross(vec3(0., 1., 0.), centre)), over = cross(centre, across);
        vec2 disc = vec2(-dot(d, across), dot(d, over)) / .128; float front = step(0., dot(d, centre)), gone = length(disc) + (1. - front) * 99.;
        // Stars in cells, each its own size, a few of them twinkling. None in front of the moon.
        vec2 stars = vec2(atan(d.x, -d.z) * 52., asin(clamp(d.y, -1., 1.)) * 52.), id = floor(stars), spot = fract(stars) - .5 - (vec2(rnd(id), rnd(id + 7.)) - .5) * .7;
        float size = rnd(id + 3.), star = step(.5, size) * smoothstep(.022 + .05 * (size - .5), 0., length(spot)) * (.35 + 1.5 * (size - .5)) * (.75 + .25 * sin(time * 2. + size * 90.));
        colour += vec3(.80, .90, 1.) * star * smoothstep(.10, .42, up) * (1. - veil) * smoothstep(1., 1.25, gone);
        if (gone < 1.) { vec4 rock = texture2D(moon, disc * .5 + .5); colour = mix(colour, rock.rgb * 1.02 + vec3(.002, .006, .012), rock.a); }
        float halo = exp(-max(0., gone - 1.) * 2.6) * front; colour += vec3(.055, .085, .12) * halo * step(1., gone) + vec3(.016, .028, .042) * exp(-max(0., gone - 1.) * .75) * front;
        vec3 lit = vec3(.006, .016, .028) + vec3(.022, .050, .060) * smoothstep(.42, .04, up) + vec3(.30, .36, .43) * exp(-max(0., gone - .7) * 1.7) * front * (.35 + thin * .5);
        lit += mix(one, two, step(.5, fract(d.x * 1.7 + .3))) * .10 * party * (1. - fract(beat) * .5) * smoothstep(.5, .05, up);
        colour = mix(colour, lit, veil * .74);
        gl_FragColor = vec4(colour, 1.);
      }`,
  });
  // Drawn after the solid things, so nothing hidden behind them is worked out.
  const mesh = new T.Mesh(new T.SphereGeometry(170, 40, 24), material); mesh.renderOrder = 5; mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Lights that move: red ones that blink on the tallest roofs, and traffic flying in lanes between the towers. */
function lights(blocks: Block[], compact: boolean) {
  const roofs = blocks.filter(({ top }) => top > 3).slice(0, 40), cars = compact ? 60 : 150, count = roofs.length + cars, from = new Float32Array(count * 3), run = new Float32Array(count * 4), ink = new Float32Array(count * 3);
  roofs.forEach(({ x, z, top, seed }, i) => { from.set([x, top + 0.5, z], i * 3); run.set([0, 0, 0, seed], i * 4); ink.set([1.6, 0.10, 0.07], i * 3); });
  for (let i = 0; i < cars; i++) {
    const lane = i % 7, turn = lane * 0.9 + 0.35, aside = 34 + lane * 8, back = lane % 2 ? 1 : -1, k = roofs.length + i, y = -7 + lane * 1.35 + hash(i) * 0.25;
    from.set([Math.sin(turn) * aside, y, -Math.cos(turn) * aside], k * 3); run.set([Math.cos(turn) * back, Math.sin(turn) * back, 2.4 + lane * 0.35, hash(i + 77) * 220], k * 4);
    ink.set(i % 2 ? [1.25, 0.98, 0.66] : [1.3, 0.20, 0.10], k * 3);
  }
  const shape = new T.BufferGeometry(), time = { value: 0 }, scale = { value: 1 };
  shape.setAttribute('position', new T.BufferAttribute(from, 3)); shape.setAttribute('run', new T.BufferAttribute(run, 4)); shape.setAttribute('ink', new T.BufferAttribute(ink, 3));
  const points = new T.Points(shape, new T.ShaderMaterial({
    uniforms: { time, scale }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, scale; attribute vec4 run; attribute vec3 ink; varying vec3 tint;
      void main() {
        bool flies = run.z > 0.; float along = mod(run.w + time * run.z, 220.) - 110.;
        vec4 seen = viewMatrix * vec4(position + (flies ? vec3(run.x * along, sin(run.w + time * .3) * .12, run.y * along) : vec3(0.)), 1.);
        // A slow blink, each roof in its own time.
        float shine = flies ? smoothstep(110., 80., abs(along)) * .8 : .12 + .88 * smoothstep(.55, .95, sin(time * 1.9 + run.w));
        tint = ink * shine * exp(seen.z * .006); gl_Position = projectionMatrix * seen; gl_PointSize = clamp((flies ? .34 : .75) * scale / max(1., -seen.z), 1.6, 14.);
      }`,
    fragmentShader: 'varying vec3 tint; void main() { float away = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(tint * pow(max(0., 1. - away), 1.6), 1.); }',
  }));
  points.frustumCulled = false;
  return { points, time, scale };
}

/** Everything outside the glass: the sky, the city to the horizon, real towers close by that move past each other as you walk, and lights between them. */
export function skyline(scene: T.Scene, photo: T.Texture, compact: boolean, snowy = false) {
  const night = heavens(compact), blocks = plan(compact), near = towers(blocks, snowy), moving = lights(blocks, compact);
  photo.wrapS = T.MirroredRepeatWrapping; photo.repeat.set(4, 1); photo.offset.x = 0.5;
  const paper = new T.MeshBasicMaterial({ map: photo, side: T.BackSide, transparent: true, depthWrite: false, alphaMap: fade() });
  cityJoins(paper);
  const far = new T.Mesh(new T.CylinderGeometry(150, 150, 118, 72, 1, true), paper); far.position.y = -10.5; far.renderOrder = -2;
  scene.add(airy(night.mesh), airy(far), airy(near), airy(moving.points));
  return {
    behind: [night.mesh, far, near] as T.Object3D[],
    /** `tall` is the height of the picture in pixels. */
    step(time: number, tall: number) { night.uniforms.time.value = moving.time.value = time; moving.scale.value = tall; },
  };
}

/** The photo gives way to the sky above its rooftops. */
function fade() {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!; canvas.width = 4; canvas.height = 256;
  const down = g.createLinearGradient(0, 0, 0, 256); down.addColorStop(0, '#000'); down.addColorStop(0.06, '#000'); down.addColorStop(0.34, '#fff'); down.addColorStop(1, '#fff');
  g.fillStyle = down; g.fillRect(0, 0, 4, 256);
  return new T.CanvasTexture(canvas);
}
