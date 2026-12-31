import * as T from 'three';
import { airy } from './kit';
import { mark } from './mark';
import { BEAT, LENGTH } from './lightshow';

const hash = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };
/** Round, golden willow, ring, one that crackles as it dies, heart, star, the Riftn mark, and a figure of the year. */
const ROUND = 0, WILLOW = 1, RING = 2, CRACKLE = 3, HEART = 4, STAR = 5, MARK = 6, DIGIT = 7;
/** What each shell is packed with. Round ones change kind from party to party, drawn ones keep their picture. */
const packed = [ROUND, ROUND, RING, ROUND, HEART, ROUND, ROUND, ROUND, STAR, ROUND, ROUND, RING, ROUND, MARK];
/** On which beat each shell opens: pairs to begin with, and everything at once for the last chord. */
const cues = [1, 1, 3, 4, 6, 6, 8, 9, 10, 11, 12, 12, 14, 15, 16, 16, 18, 19, 20, 20, 22, 22, 23, 23.5, 24, 24, 24.5, 25];

/** A point on a drawing, about one unit across. */
function picture(kind: number, t: number, into: T.Vector3, outline: T.Vector2[]) {
  const a = t * Math.PI * 2;
  if (kind === HEART) into.set(Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16, 0);
  else if (kind === STAR) { const u = t * 10, i = Math.floor(u), tip = (n: number) => { const r = n % 2 ? 0.44 : 1.05, b = n * Math.PI / 5; return new T.Vector3(Math.sin(b) * r, Math.cos(b) * r, 0); }; into.lerpVectors(tip(i), tip(i + 1), u - i); }
  else { const spot = outline[Math.floor(t * outline.length) % outline.length]; into.set(spot.x / 0.036, spot.y / 0.036, 0); }
}

/** Evenly spread points along the edge of a figure, about one unit tall. */
function figure(text: string) {
  const size = 64, canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true })!; canvas.width = canvas.height = size;
  g.font = `800 ${size - 8}px Manrope,system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, size / 2, size / 2 + 2);
  const { data } = g.getImageData(0, 0, size, size), full = (x: number, y: number) => data[(y * size + x) * 4 + 3] > 127, spots: T.Vector2[] = [];
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    if (full(x, y) && !(full(x - 1, y) && full(x + 1, y) && full(x, y - 1) && full(x, y + 1))) spots.push(new T.Vector2((x - size / 2) / size * 1.5, (size / 2 - y) / size * 1.5));
  }
  return spots;
}

/** How busy the sky is when there is no party: nothing, one now and then, or all of them for midnight. */
export type Sky = 'empty' | 'calm' | 'full';

/** Real shells: a rocket climbs, flashes, and opens into streaks that slow down, droop, change colour and burn out. */
export function fireworks(scene: T.Scene, compact: boolean, year?: number) {
  const shells = compact ? 14 : 28, sparks = compact ? 90 : 210, each = sparks + 2, total = shells * each;
  // The year is written by the last four, side by side, for the end of the song.
  const digits = year ? [...String(year)] : [], written = shells - digits.length;
  const kindOf = (i: number) => (i >= written ? DIGIT : packed[i % packed.length]);
  const beats = Array.from({ length: shells }, (_, i) => (i >= written ? 21 : cues[compact ? i * 2 : i]) * BEAT);
  const middles = beats.map(at => new T.Vector4(0, -50, 0, at)), looks = beats.map((_, i) => new T.Vector4(1, 1, 1, kindOf(i)));
  const outline = mark().flatMap(shape => shape.getSpacedPoints(Math.round(shape.getLength() * sparks / 0.62))), tint = new T.Color();
  const way = new Float32Array(total * 4), role = new Float32Array(total * 2);
  for (let i = 0; i < shells; i++) {
    const kind = kindOf(i), spots = kind === DIGIT ? figure(digits[i - written]) : outline, tilt = new T.Euler(hash(i) * 2 - 1, 0, hash(i + 40) * 2 - 1), dir = new T.Vector3();
    for (let k = 0; k < each; k++) {
      const n = i * each + k, y = 1 - 2 * (k + 0.5) / sparks, a = k * 2.399963, r = Math.sqrt(Math.max(0, 1 - y * y));
      if (kind === DIGIT) { const spot = spots[Math.floor(k / sparks * spots.length)]; dir.set(spot ? spot.x + (i - written - (digits.length - 1) / 2) * 1.02 : 0, spot?.y ?? 0, 0); }
      else if (kind >= HEART) picture(kind, k / sparks, dir, outline);
      else if (kind === RING && k % 3) dir.set(Math.cos(a), (hash(n) - 0.5) * 0.06, Math.sin(a)).applyEuler(tilt).multiplyScalar(1.12);
      else dir.set(r * Math.cos(a), y, r * Math.sin(a)).multiplyScalar(kind === RING ? 0.45 : 0.86 + hash(n) * 0.2);
      way.set([dir.x, dir.y, dir.z, hash(n + 7)], n * 4);
      role.set([i, k < sparks ? 0 : k - sparks + 1], n * 2);
    }
  }
  const plane = new T.PlaneGeometry(1, 1), shape = new T.InstancedBufferGeometry();
  shape.index = plane.index; shape.attributes.position = plane.attributes.position; shape.attributes.uv = plane.attributes.uv; shape.instanceCount = total;
  shape.setAttribute('way', new T.InstancedBufferAttribute(way, 4)); shape.setAttribute('role', new T.InstancedBufferAttribute(role, 2));
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, screen: { value: new T.Vector2(1, 1) }, middles: { value: middles }, looks: { value: looks } },
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    vertexShader: `uniform float time; uniform vec2 screen; uniform vec4 middles[${shells}], looks[${shells}]; attribute vec4 way; attribute vec2 role;
      varying vec3 ink; varying vec2 at; varying float power, blob, heat;
      vec3 dir;
      vec3 path(vec3 from, float t, float slow, float fall, float reach) { vec3 p = from + dir * reach * (1. - exp(-slow * t)); p.y -= fall * t * t; return p; }
      vec3 climb(vec3 to, float t) { float k = 1. - clamp(-t, 0., 1.); return vec3(to.x + sin(k * 9. + way.w * 6.) * .06 * (1. - k), mix(-3., to.y, 1. - (1. - k) * (1. - k)), to.z); }
      void main() {
        int i = int(role.x + .5); vec4 middle = middles[i], look = looks[i];
        float age = time - middle.w, kind = look.w, far = length(middle.xyz - cameraPosition), reach = far * (kind == 1. ? .19 : kind == 7. ? (screen.x < screen.y ? .115 : .15) : .17);
        // Pictures open facing you.
        bool drawn = kind > 3.5; vec3 back = normalize(cameraPosition - middle.xyz), right = normalize(cross(vec3(0., 1., 0.), back));
        dir = drawn ? right * way.x + cross(back, right) * way.y : way.xyz;
        float life = (kind == 1. ? 2.7 : kind == 7. ? 4.6 : drawn ? 2.5 : 1.75) * (.8 + .35 * way.w), t = age / life, slow = kind == 1. ? 1.7 : 2.5, fall = kind == 1. ? .5 : kind == 7. ? .02 : drawn ? .07 : .3;
        vec3 head, tail; float wide = .0021; blob = 0.; heat = 0.; ink = look.rgb;
        if (role.y < .5) {
          float a = max(age, 0.), lag = kind == 1. ? .5 : drawn ? .07 : .16 + .1 * t;
          head = path(middle.xyz, a, slow, fall, reach); tail = path(middle.xyz, max(0., a - lag), slow, fall, reach);
          vec3 late = kind == 1. ? vec3(1., .42, .1) : ink.gbr;
          ink = drawn ? ink : kind == 1. ? mix(vec3(1., .8, .42), late, t) : mix(ink, late, smoothstep(.45, .8, t) * step(.5, fract(role.x * .5) * 2.));
          power = step(0., age) * smoothstep(1., .55, t) * (kind == 1. ? 1.5 : kind == 7. ? 2.6 : drawn ? 1.7 : 2.1); heat = 1. - smoothstep(0., .22, t);
          // Crackle: small points that go out one by one.
          if (kind == 3. && t > .45) power *= 2.2 * step(.55, fract(sin(floor(time * 14.) * 12.9 + way.w * 781.) * 437.5));
        } else if (role.y < 1.5) {
          head = climb(middle.xyz, age); tail = climb(middle.xyz, age - .3); ink = vec3(1., .72, .36);
          power = step(-1., age) * step(age, 0.) * 1.6; heat = 1.; wide = .0024;
        } else {
          head = tail = middle.xyz; ink = mix(vec3(1.), look.rgb, .55); blob = 1.; wide = .2; power = step(0., age) * exp(-max(age, 0.) * 5.) * .5;
        }
        at = uv * 2. - 1.;
        vec4 a = projectionMatrix * viewMatrix * vec4(head, 1.), b = projectionMatrix * viewMatrix * vec4(tail, 1.);
        if (power <= .004 || a.w < .1 || b.w < .1) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec2 shapeOf = vec2(screen.x / screen.y, 1.), run = (a.xy / a.w - b.xy / b.w) * shapeOf; float size = length(run);
        vec2 along = size > 1e-5 ? run / size : vec2(0., 1.), across = vec2(-along.y, along.x);
        float thick = max(wide, 1.5 / screen.y) * 2.;
        vec4 p = mix(b, a, uv.y); p.xy += (across * at.x + along * at.y) * thick / shapeOf * p.w;
        gl_Position = p;
      }`,
    fragmentShader: `varying vec3 ink; varying vec2 at; varying float power, blob, heat;
      void main() {
        float side = max(0., 1. - abs(at.x)), k = clamp(at.y * .5 + .5, 0., 1.);
        float body = side * side * (.12 + 1.5 * pow(k, 2.4)) * smoothstep(1., .9, abs(at.y));
        float round = pow(max(0., 1. - length(at)), 2.6);
        vec3 tone = mix(ink, vec3(1.), blob > .5 ? round * .5 : heat * .75 + .35 * k * k * side);
        gl_FragColor = vec4(tone * power * mix(body, round, blob), 1.);
      }`,
  });
  const sky = new T.Mesh(shape, material); sky.frustumCulled = false; sky.visible = false; scene.add(airy(sky));
  /** Turned towards the sky beside what you are looking at, past the glass. */
  const place = (middle: T.Vector4, camera: T.PerspectiveCamera, turn: number, high: number) => {
    const { x, z } = camera.position, dx = -Math.sin(turn), dz = -Math.cos(turn);
    const far = Math.min((16 - Math.sign(dx) * x) / Math.max(1e-3, Math.abs(dx)), (17.5 - Math.sign(dz) * z) / Math.max(1e-3, Math.abs(dz)));
    middle.set(x + dx * far, Math.min(10.5, 1.6 + far * Math.tan(high)), z + dz * far, middle.w);
  };
  const half = (camera: T.PerspectiveCamera) => Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect);
  /** The year stands over the big screen, where everyone looks. */
  const write = (camera: T.PerspectiveCamera) => { for (let i = written; i < shells; i++) place(middles[i], camera, camera.rotation.y, camera.aspect < 1 ? 0.37 : 0.35); };
  let clock = 0, wait = 0, turn = 0, nextYear = 9, quiet = false;
  return {
    /** Aims the shells at both sides of what you are looking at, past the glass, with a few behind you. */
    aim(camera: T.PerspectiveCamera, colours: string[], roll: () => number) {
      const shift = Math.floor(roll() * 6), seed = Math.floor(roll() * 900), golden = roll() < 0.3;
      looks.forEach((look, i) => {
        const pack = kindOf(i), pick = roll();
        tint.set(colours[(i + shift) % 6]); if (pack === HEART) tint.set('#ff3b6b'); if (pack === MARK) tint.set('#eaf6ff'); if (pack === DIGIT) tint.set('#ffd98a');
        look.set(tint.r, tint.g, tint.b, pack === ROUND ? pick < (golden ? 0.6 : 0.25) ? WILLOW : pick < 0.75 ? ROUND : CRACKLE : pack);
      });
      const wide = half(camera), tall = camera.aspect < 1;
      middles.forEach((middle, i) => {
        const side = (i + seed) % 2 ? 1 : -1, behind = i % 9 === 7, turn = camera.rotation.y - side * (behind ? 1.7 + hash(i) : wide * (tall ? 0.15 + 0.7 * hash(i + 5 + seed) : 0.42 + 0.5 * hash(i + 5 + seed)));
        middle.w = beats[i];
        place(middle, camera, turn, 0.16 + (tall ? 0.34 : 0.24) * hash(i + 21 + seed));
      });
      write(camera); quiet = false;
    },
    step(time: number, width: number, height: number) { sky.visible = time < LENGTH + 2.6; material.uniforms.time.value = time; material.uniforms.screen.value.set(width, height); },
    /** Between two parties: shells go up by themselves all round the building, and now and then the year. */
    drift(dt: number, camera: T.PerspectiveCamera, mood: Sky, colours: string[]) {
      if (sky.visible && !quiet) return;
      if (!quiet) { quiet = true; clock = 0; wait = 0; nextYear = mood === 'full' ? 3 : 9; middles.forEach(middle => { middle.w = -99; }); }
      clock += dt; wait -= dt;
      const full = mood === 'full';
      if (mood !== 'empty' && wait <= 0) {
        wait = full ? 0.3 + Math.random() * 0.25 : 0.8 + Math.random() * 1.4;
        const i = turn++ % written, middle = middles[i], pack = kindOf(i), pick = Math.random(), tall = camera.aspect < 1;
        // Not while this one is still in the air.
        if (clock - middle.w > 3.6) {
          tint.set(pack === HEART ? '#ff3b6b' : pack === MARK ? '#eaf6ff' : colours[Math.floor(Math.random() * colours.length)]);
          looks[i].set(tint.r, tint.g, tint.b, pack === ROUND ? pick < 0.35 ? WILLOW : pick < 0.75 ? ROUND : CRACKLE : pack);
          const side = Math.random() < 0.5 ? 1 : -1, behind = Math.random() < 0.12;
          middle.w = clock + 1;
          place(middle, camera, camera.rotation.y - side * (behind ? 1.7 + Math.random() : half(camera) * (tall ? 0.1 : 0.3) + half(camera) * 0.65 * Math.random()), tall ? 0.28 + 0.22 * Math.random() : 0.16 + 0.28 * Math.random());
        }
      }
      if (digits.length && mood !== 'empty' && clock > nextYear) {
        nextYear = clock + (full ? 11 : 34); write(camera); tint.set('#ffd98a');
        for (let i = written; i < shells; i++) { middles[i].w = clock + 1; looks[i].set(tint.r, tint.g, tint.b, DIGIT); }
      }
      sky.visible = middles.some(middle => clock - middle.w < 6);
      material.uniforms.time.value = clock;
    },
  };
}
