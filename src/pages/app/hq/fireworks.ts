import * as T from 'three';
import { airy } from './kit';
import { mark } from './mark';
import { BEAT, LENGTH } from './lightshow';

const hash = (n: number) => { const s = Math.sin(n * 91.7) * 43758.5453; return s - Math.floor(s); };
/** Round, golden willow, ring, one that crackles as it dies, heart, star, and the Riftn mark. */
const ROUND = 0, WILLOW = 1, RING = 2, CRACKLE = 3, HEART = 4, STAR = 5, MARK = 6;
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

/** Real shells: a rocket climbs, flashes, and opens into streaks that slow down, droop, change colour and burn out. */
export function fireworks(scene: T.Scene, compact: boolean) {
  const shells = compact ? 14 : 28, sparks = compact ? 90 : 210, each = sparks + 2, total = shells * each;
  const beats = Array.from({ length: shells }, (_, i) => cues[compact ? i * 2 : i] * BEAT);
  const middles = beats.map(at => new T.Vector4(0, -50, 0, at)), looks = beats.map((_, i) => new T.Vector4(1, 1, 1, packed[i % packed.length]));
  const outline = mark().flatMap(shape => shape.getSpacedPoints(Math.round(shape.getLength() * sparks / 0.62))), tint = new T.Color();
  const way = new Float32Array(total * 4), role = new Float32Array(total * 2);
  for (let i = 0; i < shells; i++) {
    const kind = packed[i % packed.length], tilt = new T.Euler(hash(i) * 2 - 1, 0, hash(i + 40) * 2 - 1), dir = new T.Vector3();
    for (let k = 0; k < each; k++) {
      const n = i * each + k, y = 1 - 2 * (k + 0.5) / sparks, a = k * 2.399963, r = Math.sqrt(Math.max(0, 1 - y * y));
      if (kind >= HEART) picture(kind, k / sparks, dir, outline);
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
        float age = time - middle.w, kind = look.w, far = length(middle.xyz - cameraPosition), reach = far * (kind == 1. ? .19 : .17);
        // Pictures open facing you.
        bool drawn = kind > 3.5; vec3 back = normalize(cameraPosition - middle.xyz), right = normalize(cross(vec3(0., 1., 0.), back));
        dir = drawn ? right * way.x + cross(back, right) * way.y : way.xyz;
        float life = (kind == 1. ? 2.7 : drawn ? 2.5 : 1.75) * (.8 + .35 * way.w), t = age / life, slow = kind == 1. ? 1.7 : 2.5, fall = kind == 1. ? .5 : drawn ? .07 : .3;
        vec3 head, tail; float wide = .0021; blob = 0.; heat = 0.; ink = look.rgb;
        if (role.y < .5) {
          float a = max(age, 0.), lag = kind == 1. ? .5 : drawn ? .07 : .16 + .1 * t;
          head = path(middle.xyz, a, slow, fall, reach); tail = path(middle.xyz, max(0., a - lag), slow, fall, reach);
          vec3 late = kind == 1. ? vec3(1., .42, .1) : ink.gbr;
          ink = drawn ? ink : kind == 1. ? mix(vec3(1., .8, .42), late, t) : mix(ink, late, smoothstep(.45, .8, t) * step(.5, fract(role.x * .5) * 2.));
          power = step(0., age) * smoothstep(1., .55, t) * (kind == 1. ? 1.5 : drawn ? 1.7 : 2.1); heat = 1. - smoothstep(0., .22, t);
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
  return {
    /** Aims the shells at both sides of what you are looking at, past the glass, with a few behind you. */
    aim(camera: T.PerspectiveCamera, colours: string[], roll: () => number) {
      const shift = Math.floor(roll() * 6), seed = Math.floor(roll() * 900), golden = roll() < 0.3;
      looks.forEach((look, i) => {
        const pack = packed[i % packed.length], pick = roll();
        tint.set(colours[(i + shift) % 6]); if (pack === HEART) tint.set('#ff3b6b'); if (pack === MARK) tint.set('#eaf6ff');
        look.set(tint.r, tint.g, tint.b, pack === ROUND ? pick < (golden ? 0.6 : 0.25) ? WILLOW : pick < 0.75 ? ROUND : CRACKLE : pack);
      });
      const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect), tall = camera.aspect < 1, { x, z } = camera.position;
      middles.forEach((middle, i) => {
        const side = (i + seed) % 2 ? 1 : -1, behind = i % 9 === 7, turn = camera.rotation.y - side * (behind ? 1.7 + hash(i) : half * (tall ? 0.15 + 0.7 * hash(i + 5 + seed) : 0.42 + 0.5 * hash(i + 5 + seed)));
        const dx = -Math.sin(turn), dz = -Math.cos(turn), far = Math.min((16 - Math.sign(dx) * x) / Math.max(1e-3, Math.abs(dx)), (17.5 - Math.sign(dz) * z) / Math.max(1e-3, Math.abs(dz)));
        middle.set(x + dx * far, Math.min(10.5, 1.6 + far * Math.tan(0.16 + (tall ? 0.34 : 0.24) * hash(i + 21 + seed))), z + dz * far, middle.w);
      });
    },
    step(time: number, width: number, height: number) { sky.visible = time < LENGTH + 2.6; material.uniforms.time.value = time; material.uniforms.screen.value.set(width, height); },
  };
}
