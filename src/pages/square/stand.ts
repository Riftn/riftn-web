import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEAT } from './beat';
import { heading, STAND } from './ground';
import { haze, nowhere, type Lights } from './light';
import { winter } from './season';

type Paint = [r: number, g: number, b: number];
const WOOD: Paint = [0.12, 0.045, 0.022], DARK: Paint = [0.016, 0.016, 0.022], METAL: Paint = [0.16, 0.16, 0.18], RED: Paint = [0.55, 0.025, 0.04], CREAM: Paint = [0.62, 0.54, 0.42], SNOW: Paint = [0.62, 0.68, 0.79], LAMP: Paint = [3.2, 1.75, 0.7], BLUE: Paint = [0.35, 1.5, 2.6];
/** How a part moves: it stands still, it glows, a cone jumps with the beat, a bar of light goes up and down, the record turns. */
const STILL = 0, GLOW = 1, CONE = 2, BAR = 3, DISC = 4;

/** The music stand: a little wooden booth with a striped roof, a record on the desk and a stack of speakers on either side. It looks along z. */
function build(fine: boolean) {
  const parts: T.BufferGeometry[] = [], round = fine ? 18 : 12;
  const put = (shape: T.BufferGeometry, paint: Paint, kind = STILL, which = 0) => { const many = shape.attributes.position.count; shape.deleteAttribute('uv'); shape.setAttribute('paint', new T.Float32BufferAttribute(Array.from({ length: many }, () => paint).flat(), 3)); shape.setAttribute('part', new T.Float32BufferAttribute(Array.from({ length: many }, () => [kind, which]).flat(), 2)); parts.push(shape); };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint, kind = STILL, which = 0) => put(new T.BoxGeometry(w, h, d).translate(x, y, z), paint, kind, which);
  // The floor, the desk with its boards, and what stands on it.
  put(new T.CylinderGeometry(2.45, 2.55, 0.16, round * 2).translate(0, 0.08, 0), WOOD); put(new T.TorusGeometry(2.5, 0.025, 6, round * 2).rotateX(Math.PI / 2).translate(0, 0.15, 0), LAMP, GLOW);
  for (let i = 0; i < 8; i++) box(-0.98 + i * 0.28, 0.66, 0.62, 0.265, 1, 0.06, i % 2 ? WOOD : [0.15, 0.06, 0.03]);
  box(0, 0.66, 0.28, 2.2, 1, 0.62, WOOD); box(0, 1.19, 0.32, 2.42, 0.07, 0.84, CREAM); box(0, 1.27, 0.3, 1.7, 0.1, 0.52, DARK);
  for (const side of [-1, 1]) { put(new T.CylinderGeometry(0.2, 0.2, 0.025, round).translate(side * 0.52, 1.335, 0.3), DARK, DISC, side); put(new T.CylinderGeometry(0.075, 0.075, 0.03, round).translate(side * 0.52, 1.337, 0.3), RED, DISC, side); box(side * 0.52 + 0.1, 1.352, 0.3, 0.16, 0.006, 0.012, METAL, DISC, side); }
  for (let i = 0; i < 4; i++) box(-0.12 + i * 0.08, 1.335, 0.32, 0.03, 0.03, 0.14, i % 2 ? BLUE : LAMP, GLOW);
  // Bars of light on the front that follow the music.
  for (let i = 0; i < 12; i++) box(-0.88 + i * 0.16, 0.5, 0.665, 0.1, 0.7, 0.02, [0.25 + i * 0.2, 1.7 - i * 0.12, 2.6 - i * 0.1], BAR, i);
  // Four posts and a striped roof, with lamps along its edge.
  for (const x of [-1.2, 1.2]) for (const z of [-0.75, 0.75]) put(new T.CylinderGeometry(0.045, 0.045, 2.75, 10).translate(x, 1.5, z), CREAM);
  const cloth = 12; for (let i = 0; i < cloth; i++) for (const [side, lean] of [[1, 0.46], [-1, -0.46]]) { const wide = 2.8 / cloth, x = -1.4 + (i + 0.5) * wide, paint = i % 2 ? CREAM : RED; put(new T.BoxGeometry(wide, 0.04, 1.16).rotateX(lean).translate(x, 3.1, side * 0.52), paint); if (side > 0) put(new T.CylinderGeometry(wide / 2, wide / 2, 0.03, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2).translate(x, 2.85, 1.05), paint); }
  if (winter) for (const [side, lean] of [[1, 0.46], [-1, -0.46]]) put(new T.BoxGeometry(2.7, 0.09, 1).rotateX(lean).translate(0, 3.19, side * 0.46), SNOW);
  for (let i = 0; i < 13; i++) put(new T.SphereGeometry(0.035, 8, 6).translate(-1.35 + i * 0.225, 2.72 + 0.03 * Math.cos(i * 2), 1.1), LAMP, GLOW, i);
  // The speakers: a big one below for what you feel, two above for the rest.
  for (const side of [-1, 1]) {
    const x = side * 1.85, speaker = (y: number, w: number, h: number, cones: [number, number][]) => { box(x, y + h / 2, 0.1, w, h - 0.03, 0.8, DARK); for (const [up, r] of cones) { put(new T.TorusGeometry(r, 0.028, 8, round).translate(x, y + up, 0.51), METAL); put(new T.CylinderGeometry(r * 0.96, r * 0.4, 0.12, round, 1, true).rotateX(Math.PI / 2).translate(x, y + up, 0.47), [0.05, 0.05, 0.06], CONE); put(new T.SphereGeometry(r * 0.42, round, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1).rotateX(Math.PI / 2).translate(x, y + up, 0.43), BLUE, CONE, 1); } };
    speaker(0.16, 1.05, 1.05, [[0.52, 0.4]]); speaker(1.21, 0.9, 0.85, [[0.33, 0.25], [0.68, 0.1]]); speaker(2.06, 0.9, 0.85, [[0.33, 0.25], [0.68, 0.1]]); if (winter) box(x, 2.94, 0.1, 0.88, 0.07, 0.78, SNOW);
  }
  return mergeGeometries(parts);
}

/** The stand with the radio of the square, and the notes that rise from it. */
export function stand(time: { value: number }, high: { value: number }, light: Lights, fine: boolean) {
  const group = new T.Group(), { x, z } = STAND, { warm, from } = light.at(x, z, nowhere()), beat = { value: 0 }, kick = { value: 0 }, playing = { value: 1 };
  group.position.set(x, 0, z); group.rotation.y = heading(STAND);
  const booth = new T.Mesh(build(fine), new T.ShaderMaterial({
    uniforms: { beat, kick, playing, flash: light.flash, warm: { value: warm }, from: { value: from.clone().normalize() } }, side: T.DoubleSide,
    vertexShader: `uniform float beat, kick, playing; attribute vec3 paint; attribute vec2 part; varying vec3 vAt, vN, vPaint; varying float vGlow;
      void main() {
        vec3 p = position, n = normal; float kind = part.x; vGlow = 0.;
        if (kind > .5 && kind < 1.5) vGlow = 1. + .35 * kick;
        if (kind > 1.5 && kind < 2.5) { p.z += .035 * kick; vGlow = part.y * (.12 + .9 * kick); }
        if (kind > 2.5 && kind < 3.5) { float loud = .12 + .88 * playing * abs(sin(beat * 1.5708 + part.y * 1.9) * sin(beat * .7 + part.y * 2.7)) * (.55 + .45 * exp(-fract(beat + part.y * .25) * 2.)); p.y = .2 + (p.y - .15) * loud; vGlow = 1.; }
        if (kind > 3.5) { float a = beat * 1.1, s = sin(a), c = cos(a); vec2 q = p.xz - vec2(part.y * .52, .3); p.xz = mat2(c, s, -s, c) * q + vec2(part.y * .52, .3); }
        vec4 at = modelMatrix * vec4(p, 1.); vAt = at.xyz; vN = mat3(modelMatrix) * n; vPaint = paint; gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `uniform vec3 flash, warm, from; varying vec3 vAt, vN, vPaint; varying float vGlow; ${haze}
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt); if (dot(n, v) < 0.) n = -n; float lit = max(dot(n, from) * .7 + .3, 0.), rim = pow(1. - max(dot(n, v), 0.), 3.);
        // The lamps under the roof light the desk, and the ground is dark underneath.
        float under = exp(-abs(vAt.y - 1.9) * .9) * .9; vec3 lamp = warm * 1.6 * lit + vec3(1., .55, .24) * under + vec3(.2, .22, .38) * (.6 + .4 * n.y) + flash * .7;
        gl_FragColor = vec4(hazy(vPaint * lamp * (.55 + .45 * smoothstep(0., .8, vAt.y)) + vec3(.09, .08, .12) * rim * lit + vPaint * vGlow, vAt), 1.);
      }`,
  })); group.add(booth);

  // Notes that float up and away.
  const art = document.createElement('canvas'); art.width = 128; art.height = 64; const pen = art.getContext('2d')!; pen.font = '700 54px system-ui, "Segoe UI Symbol", "Noto Sans Symbols 2", sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.fillStyle = '#fff'; pen.fillText('\u266A', 32, 34); pen.fillText('\u266B', 96, 34);
  const map = new T.CanvasTexture(art); map.flipY = false; const many = 9, seeds = new T.BufferGeometry(); seeds.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: many * 3 }, () => 0), 3)); seeds.setAttribute('seed', new T.Float32BufferAttribute(Array.from({ length: many }, (_, i) => i / many), 1));
  const notes = new T.Points(seeds, new T.ShaderMaterial({
    uniforms: { time, high, playing, map: { value: map } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, high, playing; attribute float seed; varying vec4 c; varying float kind;
      void main() { float t = fract(time * .11 + seed), side = fract(seed * 4.5) < .5 ? -1. : 1.; vec3 p = vec3(side * (1.85 + .5 * t) + sin(time * 1.3 + seed * 30.) * .28 * t, 2.6 + 2.6 * t, .5 + .7 * t); vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q;
        gl_PointSize = min(high * projectionMatrix[1][1] * .5 * .42 / max(-q.z, 1.), 90.); kind = step(.5, fract(seed * 2.25)); c = vec4(mix(vec3(.5, 1.3, 2.), vec3(2., 1.1, .5), fract(seed * 3.4)), smoothstep(0., .12, t) * smoothstep(1., .5, t) * playing); }`,
    fragmentShader: 'uniform sampler2D map; varying vec4 c; varying float kind; void main() { gl_FragColor = vec4(c.rgb * c.a * texture2D(map, vec2((gl_PointCoord.x + kind) * .5, gl_PointCoord.y)).a, 1.); }',
  })); notes.frustumCulled = false; notes.renderOrder = 9; group.add(notes);
  return {
    group,
    /** now: the time of day, which the music goes by too. on: whether it is playing. thump: how hard the music hits, or null to go by the beat. */
    step(now: number, on: boolean, thump: number | null) { beat.value = now / 1000 / BEAT % 4096; const hit = (thump ?? Math.exp(-(beat.value % 1) * 5)) * playing.value; kick.value = Math.max(hit, kick.value * 0.86); playing.value += ((on ? 1 : 0) - playing.value) * 0.08; },
  };
}
