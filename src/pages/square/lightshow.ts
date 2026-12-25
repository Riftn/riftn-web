import * as T from 'three';
import { BEAT, PART } from './beat';
import type { Lights } from './light';

/** Seconds from one show to the next: often while nobody speaks, and only at the quarters while somebody does. How long one lasts, and each of its five parts. */
const EVERY = 180, SELDOM = 900, LONG = PART * 5 + 2;

const HUE = `vec3 hue(float h) { h = fract(h + show.w * .2) * 5.; vec3 a = vec3(.02, .4, 1.), b = vec3(.3, .08, 1.), c = vec3(1., .05, .38), d = vec3(1., .34, .03), e = vec3(.02, .8, .42); return h < 1. ? mix(a, b, h) : h < 2. ? mix(b, c, h - 1.) : h < 3. ? mix(c, d, h - 2.) : h < 4. ? mix(d, e, h - 3.) : mix(e, a, h - 4.); }`;

/**
 * What the projectors throw at the town hall, worked out from where a point of
 * it is. `show`: seconds into the show, how strong it is, how far the lamps of
 * the house are down, and which show it is: each has its own colours.
 */
export const played = `
  uniform vec4 show; uniform float front;
  float some(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
${HUE}
  /** The house is drawn in lines of light, from the ground up: everything carved shines, and a thin net lies over the walls. */
  vec3 drawn(vec3 p, vec3 n, float t, float dots, float carved) {
    float high = t * t * .62 + t * 1.2; vec3 g = abs(fract(p / 1.05 + .5) - .5) * 1.05 + step(.7, abs(n)); float gap = min(g.x, min(g.y, g.z)), wide = .022 + dots;
    float line = smoothstep(wide * 1.6, wide * .5, gap) * min(1., .03 / dots), under = step(p.y, high);
    float wave = pow(.5 + .5 * sin(p.y * .5 - t * 3.4 + abs(p.x) * .22), 6.);
    return mix(vec3(.02, .42, 1.), vec3(.35, .1, 1.), smoothstep(4., 30., p.y)) * under * (line * mix(.9, .2, carved) + carved * (.34 + 1.7 * wave) + .03 + .8 * exp((p.y - high) * .5)) + vec3(.6, .9, 1.) * 4. * exp(-abs(p.y - high) * 4.);
  }
  /** Every column and every bay between them is a bar that jumps with the beat. */
  vec3 bars(vec3 p, float t) {
    float bar = floor((abs(p.x) - 1.8) / 1.575 + .5), beat = t / ${BEAT.toFixed(4)}, k = floor(beat), f = fract(beat), high = (5. + 17. * some(vec2(bar, k)) * (1. - .35 * step(9., bar))) * (1. - .55 * f * f) + 1.5;
    float step_ = p.y / .72, lit = step(p.y, high) * smoothstep(.0, .1, fract(step_) - .1) * smoothstep(0., .06, .5 - abs(fract((abs(p.x) - 1.8) / 1.575 + .5) - .5) - .03);
    return (p.y < 11. ? mix(vec3(.0, .35, 1.), vec3(.45, .05, 1.), p.y / 11.) : mix(vec3(.45, .05, 1.), vec3(1., .04, .4), min(p.y / 11. - 1., 1.))) * lit * (.7 + .5 * (1. - f)) + vec3(1.1) * lit * step(high - .75, p.y);
  }
  /** Rings that run out from the clock. */
  vec3 rings(vec3 p, float t) {
    vec2 q = p.xy - vec2(0., 19.65); float far = length(q), round = atan(q.x, q.y), run = far * .42 - t * 2.3, ring = pow(.5 + .5 * cos(run * 3.14159), 5.), ray = .5 + .5 * cos(round * 12. + t * 1.3 * (mod(floor(run * .5 + .5), 2.) * 2. - 1.));
    return hue(floor(run * .5 + .5) * .17) * ring * (.4 + 2.5 * smoothstep(.35, .65, ray)) + hue(t * .1) * .12;
  }
  /** The stones turn over one by one, and every side has another colour. */
  vec3 tiles(vec3 p, float t) {
    float row = floor(p.y / 1.1); vec2 q = vec2(p.x / 1.9 + mod(row, 2.) * .5, p.y / 1.1), id = vec2(floor(q.x), row), f = abs(fract(q) - .5);
    float turn = t * 1.15 - length(id * vec2(1.9, 1.1) - vec2(0., 6.)) * .09 - some(id) * .5, over = floor(turn), w = abs(cos(fract(turn) * 3.14159)); w = turn < 0. ? 0. : w;
    float side = over + step(.5, fract(turn)), face = smoothstep(.0, .03, w * .47 - f.x) * smoothstep(0., .05, .45 - f.y);
    return hue(some(id * .37 + side * 7.1) * .22 + side * .21 + p.x * .008) * face * (.3 + .85 * w * w) * mix(.6, 1.25, some(id + side));
  }
  /** Ink in water, all over the house, and gold to finish. */
  vec3 ink(vec3 p, float t) {
    vec2 q = p.xy * .11 + p.z * .03; for (float i = 1.; i < 5.; i++) q += vec2(sin(q.y * 1.7 * i + t * .9 + i), cos(q.x * 1.5 * i - t * .7 + i * 2.)) * .42 / i;
    float vein = pow(.5 + .5 * sin(q.x * 3. + q.y * 2.), 3.); vec3 c = hue(q.x * .16 + q.y * .1 + t * .04) * (.16 + 1.25 * vein);
    return mix(c, vec3(1.7, .82, .26) * (.75 + .6 * vein), smoothstep(6.6, 8.2, t));
  }
  vec3 playing(vec3 at, vec3 n, float dots, float carved) {
    vec3 p = at - vec3(0., 0., front), c = vec3(0.);
    for (int i = 0; i < 5; i++) {
      float t = show.x - float(i) * ${PART.toFixed(1)}, much = smoothstep(-.6, .5, t) * smoothstep(${PART.toFixed(1)} + .5, ${PART.toFixed(1)} - .5, t); if (much < .001) continue; t = max(t, 0.);
      c += much * (i == 0 ? drawn(p, n, t, dots, carved) : i == 1 ? bars(p, t) : i == 2 ? rings(p, t) : i == 3 ? tiles(p, t) : ink(p, t));
    }
    // It comes from out in the square, so what faces away stays dark.
    return c * show.y * clamp(n.z * .95 + .12 + .25 * max(-n.y, 0.), 0., 1.);
  }`;

/** Searchlights on the roof and behind it, that swing over the sky together. */
function searchlights(show: { value: T.Vector4 }, hall: number) {
  const lamps = [[-24, 9, -7], [-14.6, 13, -10], [-9, 17, -13], [9, 17, -13], [14.6, 13, -10], [24, 9, -7]], from: number[] = [], beam: number[] = [], index: number[] = [];
  lamps.forEach(([x, y, z], i) => { for (const [side, along] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { from.push(x, y, z + hall); beam.push(side, along, i); } index.push(...[0, 1, 2, 2, 1, 3].map(k => k + i * 4)); });
  const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(from, 3)); shape.setAttribute('beam', new T.Float32BufferAttribute(beam, 3)); shape.setIndex(index);
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms: { show }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: `uniform vec4 show; attribute vec3 beam; varying vec2 u; varying vec3 c; ${HUE}
      void main() {
        // They come up one after another, cross over the tower, and stand straight for the end.
        float t = show.x, i = beam.z, out_ = sign(position.x), far = abs(i - 2.5), swing = sin(t * .72 - far * .5) * .5 + .18 * sin(t * 1.9 + far), end = smoothstep(${(PART * 5 - 3).toFixed(1)}, ${(PART * 5 - 1).toFixed(1)}, t);
        vec3 way = normalize(vec3(out_ * mix(swing, .16 + far * .06, end), 1., mix(.1 + .22 * cos(t * .5 + far), .05, end))), side = normalize(cross(way, position - cameraPosition)); float on = smoothstep(far * .5, far * .5 + 1.4, t);
        u = beam.xy; c = mix(hue(floor(t / ${PART.toFixed(1)}) * .23 + far * .09 + t * .012), vec3(1., .62, .24), end) * show.y * on; gl_Position = projectionMatrix * viewMatrix * vec4(position + way * beam.y * 85. + side * beam.x * (.45 + 5. * beam.y), 1.);
      }`,
    fragmentShader: 'varying vec2 u; varying vec3 c; void main() { float d = u.x; gl_FragColor = vec4(c * (exp(-d * d * 5.) - .0067) * pow(1. - u.y, 1.6) * (.55 + .5 * exp(-u.y * 9.)), 1.); }',
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; return mesh;
}

/** When there is a show and what everybody sees of it. It goes by the clock, so nobody has to be told. */
export function lightshow(light: Lights, hall: number) {
  const uniforms = { show: { value: new T.Vector4() }, front: { value: hall } }, { value: show } = uniforms.show, calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let power = 0, on = false, spoken = false;
  const tints = ['#2aa6ff', '#b04cff', '#ff5a9e', '#ffa04a', '#ffc46b'].map(color => new T.Color(color)), glow = new T.Color(), beams = searchlights(uniforms.show, hall);
  return {
    uniforms, beams,
    /** Whether there is one on right now. */
    get on() { return show.y > 0.3; },
    /** Seconds into the one that is on, for its tune. There is none while somebody has the word. */
    get into() { return on && !spoken ? show.x : null; },
    step(now: number, dt: number, hosting: boolean) {
      const every = hosting ? SELDOM : EVERY, into = now / 1000 % every; spoken = hosting; on = into < LONG;
      power += ((on ? 1 : 0) - power) * (1 - Math.exp(-1.6 * dt)); if (!on && power < 0.004) power = 0;
      show.set(on ? into : Math.min(show.x + dt, LONG + 9), power * T.MathUtils.smoothstep(LONG - show.x, 0, 1.2), power, Math.floor(now / 1000 / EVERY) % 5);
      // Whoever asked for less motion sees it on the building alone, without searchlights or a square that pulses along.
      beams.visible = !calm && show.y > 0.002;
      // Some of it falls back on the square.
      if (show.y > 0.01) { const part = Math.min(4, Math.floor(show.x / PART)), beat = calm ? 0.7 : 1 - 0.4 * (show.x / BEAT % 1); light.flash.value.add(glow.copy(tints[part]).multiplyScalar(0.1 * show.y * beat)); }
    },
  };
}
