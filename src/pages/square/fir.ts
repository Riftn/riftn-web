import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEAT } from './beat';
import { hill } from './ground';
import { haze, nowhere, type Lights } from './light';
import { WHITE } from './season';
import { shine } from './stone';

/** Where it stands: on the lawn, in front of the right wing of the town hall. */
const AT = { x: 22.5, z: -48.5 }, HIGH = 15.5, WIDE = 4.9;

/** One branch from above, painted once: a stem, its twigs, and every needle on them. */
function branch() {
  const art = document.createElement('canvas'), w = art.width = 256, h = art.height = 512, pen = art.getContext('2d')!; pen.lineCap = 'round'; let seed = 5; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const line = (x0: number, y0: number, x1: number, y1: number, wide: number, color: string) => { pen.strokeStyle = color; pen.lineWidth = wide; pen.beginPath(); pen.moveTo(x0, y0); pen.lineTo(x1, y1); pen.stroke(); };
  const twig = (x0: number, y0: number, turn: number, long: number) => {
    const sin = Math.sin(turn), cos = -Math.cos(turn); line(x0, y0, x0 + sin * long, y0 + cos * long, 3, '#4a3524');
    for (let d = 2; d < long + 6; d += 2.1) for (const side of [-1, 1]) { const a = turn + side * (0.55 + roll() * 0.4), size = (9 + roll() * 6) * Math.min(1, 0.45 + (long + 8 - d) / 26), x = x0 + sin * Math.min(d, long), y = y0 + cos * Math.min(d, long), g = 78 + roll() * 62; line(x, y, x + Math.sin(a) * size, y - Math.cos(a) * size, 1.7, `rgb(${g * 0.42},${g},${g * 0.62})`); }
  };
  for (let y = h - 14; y > 40; y -= 21) { const wide = Math.sin(Math.min(1, (h - y) / 150) * 1.57) * Math.min(1, (y + 40) / 330) * 112; for (const side of [-1, 1]) twig(w / 2, y + side * 5, side * (0.86 + roll() * 0.18), wide * (0.86 + roll() * 0.2)); }
  twig(w / 2, h - 2, 0, h - 26);
  const map = new T.CanvasTexture(art); map.premultiplyAlpha = true; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; return map;
}

/** A fir as tall as the hall, with snow on its branches, lights that keep time with the show, baubles, a star, and presents under it. Nothing of it is a file. */
export function fir(time: { value: number }, high: { value: number }, light: Lights, show: { value: T.Vector4 }, fine: boolean) {
  let seed = 11; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const all = new T.Group(), foot = hill(AT.x, AT.z), lit = light.at(AT.x, AT.z, nowhere()), base = new T.Vector3(AT.x, foot, AT.z);
  const ways: number[] = [], tips: [x: number, y: number, z: number, turn: number][] = [], rows = fine ? 30 : 22;
  for (let row = 0; row < rows; row++) {
    const t = row / (rows - 1), r = WIDE * (1 - t) ** 0.94 + 0.3, many = Math.max(6, Math.round(r * (fine ? 9.4 : 6.6)));
    for (let i = 0; i < many; i++) {
      // Low branches hang, high ones reach up. Every other one is shorter, so no row reads as a ring.
      const turn = (i + (row % 2) / 2 + (roll() - 0.5) * 0.7) / many * Math.PI * 2, long = r * (i % 2 ? 1 : 0.8) * (0.9 + roll() * 0.2), y = 1.25 + t * (HIGH - 2.2) + (roll() - 0.5) * 0.35, lean = T.MathUtils.lerp(-0.4, 0.55, t ** 2.4) + (roll() - 0.5) * 0.16;
      ways.push(turn, y, long, lean); const out = long * Math.cos(lean) * 0.96; tips.push([Math.sin(turn) * out, y + long * Math.sin(lean) - long * 0.1, Math.cos(turn) * out, turn]);
    }
  }
  const spots: number[] = [], index: number[] = []; for (let v = 0; v < 4; v++) for (const u of [-1, 0, 1]) spots.push(u, 0, v / 3);
  for (let v = 0; v < 3; v++) for (let u = 0; u < 2; u++) { const a = v * 3 + u; index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  const card = new T.InstancedBufferGeometry(); card.setAttribute('position', new T.Float32BufferAttribute(spots, 3)); card.setIndex(index); card.setAttribute('way', new T.InstancedBufferAttribute(new Float32Array(ways), 4)); card.instanceCount = ways.length / 4;
  const warm = `vec3(${[lit.warm.r, lit.warm.g, lit.warm.b].map(v => (v * 0.9 + 0.02).toFixed(3)).join(',')})`;
  const boughs = new T.Mesh(card, new T.ShaderMaterial({
    uniforms: { time, map: { value: branch() }, flash: light.flash, base: { value: base } }, side: T.DoubleSide, alphaToCoverage: true,
    vertexShader: `
      uniform float time; uniform vec3 base; attribute vec4 way; varying vec3 vAt, vN; varying vec2 vUv;
      void main() {
        float v = position.z, long_ = way.z, s = sin(way.x), c = cos(way.x), wide = long_ * mix(.3, .4, fract(way.y * 7.3)) + .12, sway = sin(time * .9 + way.x * 3. + way.y) * .012 * long_ * v;
        // Along the branch: out, and down again towards the tip. Across it: the sides hang.
        float lean = way.w, droop = -.1 * long_ * v * v - .16 * abs(position.x) * wide; vec3 p = vec3(position.x * wide, sin(lean) * long_ * v + droop + sway, cos(lean) * long_ * v), n = normalize(vec3(position.x * .5, cos(lean) + .1, -sin(lean) + .25 * v));
        mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vAt = turn * p + vec3(0., way.y, 0.) + base; vN = turn * n; vUv = vec2(position.x * .5 + .5, v); gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 flash, base; varying vec3 vAt, vN; varying vec2 vUv; ${haze} ${shine}
      void main() {
        vec2 gx = dFdx(vUv) * vec2(256., 512.), gy = dFdy(vUv) * vec2(256., 512.); float dots = sqrt(max(dot(gx, gx), dot(gy, gy))); vec4 leaf = texture2D(map, vUv); float solid = clamp((leaf.a - .36) / clamp(dots * .3, .12, .4) + .5, 0., 1.); if (solid < .06) discard;
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), out_ = vec3(vAt.xz - base.xz, 0.).xzy; float above = dot(n, v), deep = smoothstep(.1, .95, vUv.y), up = clamp((vAt.y - base.y) / ${HIGH.toFixed(1)}, 0., 1.);
        // The heart of the tree is dark. The town hall and the lamps light it from below, the sky from above.
        vec3 lamp = ${warm} * (1.2 - .7 * up) + vec3(.085, .1, .17) * (.6 + .4 * n.y) + vec3(.34, .19, .08) * (.35 + .65 * deep) + flash * .5; lamp *= mix(.1, 1., deep * deep);
        float lies = smoothstep(.5, .72, .56 * cloudy(vAt.xz * 1.9 + vec2(vAt.y * 2.3, -vAt.y * 1.7)) + .26 * vUv.y + .24 * cloudy(vAt.xz * 9. + vAt.y * 5.) + .1 * n.y) * smoothstep(-.1, .16, above);
        vec3 green = leaf.rgb / max(leaf.a, .02), c = mix(green * vec3(.6, .75, .7), ${WHITE} * mix(.42, 1.12, smoothstep(.06, .24, green.g)), lies * .88); gl_FragColor = vec4(hazy(c * lamp * 1.7, vAt), solid);
      }`,
  })); boughs.frustumCulled = false; boughs.renderOrder = 1; all.add(boughs);

  // The trunk, and a dark core so that no light comes through from behind.
  const trunk = new T.Mesh(mergeGeometries([new T.CylinderGeometry(0.2, 0.34, 2.4, 10).translate(0, 1, 0), new T.CylinderGeometry(0.03, WIDE * 0.44, HIGH - 3.4, 14, 1, true).translate(0, HIGH / 2 + 0.35, 0)]), new T.MeshBasicMaterial({ color: new T.Color(0.012, 0.016, 0.018), side: T.DoubleSide }));
  trunk.position.copy(base); all.add(trunk);

  // Lights on the tips and further in, most of them warm. They run up the tree with the beat of the light show.
  const bulbs: number[] = [], tint: number[] = [], COLORS = [[1, 0.6, 0.24], [1, 0.6, 0.24], [1, 0.66, 0.32], [1, 0.12, 0.08], [0.16, 0.42, 1], [1, 0.42, 0.05]];
  for (const [x, y, z] of tips) { if (roll() < (fine ? 0.92 : 0.8)) { const k = 0.74 + roll() * 0.27; bulbs.push(x * k, y + 0.1 + (1 - k) * 0.7, z * k); tint.push(...COLORS[Math.floor(roll() * COLORS.length)]); } }
  const chain = new T.BufferGeometry(); chain.setAttribute('position', new T.Float32BufferAttribute(bulbs, 3)); chain.setAttribute('tint', new T.Float32BufferAttribute(tint, 3));
  const lamps = new T.Points(chain, new T.ShaderMaterial({
    uniforms: { time, high, show, base: { value: base } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, high; uniform vec4 show; uniform vec3 base; attribute vec3 tint; varying vec3 c;
      void main() {
        vec4 q = viewMatrix * vec4(position + base, 1.); vec2 out_ = normalize(position.xz + 1e-4), to = normalize(cameraPosition.xz - base.xz); q.xyz *= 1. - .35 / max(-q.z, 1.); gl_Position = projectionMatrix * q; float r = high * projectionMatrix[1][1] * .5 * .4 / max(-q.z, .1);
        float beat = show.x / ${BEAT}, run = exp(-6. * fract(beat * .5 - position.y / ${HIGH.toFixed(1)})), calm = .72 + .28 * sin(time * 1.3 + position.x * 31. + position.y * 17.);
        // What hangs on the far side is hidden by the tree.
        c = tint * 10. * mix(calm, .25 + 2.4 * run, show.y) * min(1., r / 3.5) * smoothstep(-.35, .1, dot(out_, to)); gl_PointSize = clamp(r, 3., 60.); }`,
    fragmentShader: 'varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * (exp(-d * d * 16.) + .07 * max(0., 1. - d) * max(0., 1. - d)), 1.); }',
  })); lamps.frustumCulled = false; lamps.renderOrder = 7; all.add(lamps);

  // Baubles, presents and the star share one small recipe: a colour, the light from the hall, and the sky in what is polished.
  const painted = (shape: T.BufferGeometry, color: number[], polish: number) => { const flat = shape.index ? shape.toNonIndexed() : shape, many = flat.attributes.position.count; flat.setAttribute('paint', new T.Float32BufferAttribute(Array.from({ length: many }, () => [...color, polish]).flat(), 4)); return flat; };
  const things: T.BufferGeometry[] = [], ball = new T.IcosahedronGeometry(1, fine ? 2 : 1); ball.setAttribute('normal', ball.attributes.position.clone());
  tips.forEach(([x, y, z, turn], i) => { if (i % (fine ? 5 : 8) !== 2 || y > HIGH - 1.6) return; const size = 0.13 + roll() * 0.1; things.push(painted(ball.clone().scale(size, size, size).translate(x + Math.sin(turn) * 0.05, y - 0.12, z + Math.cos(turn) * 0.05), [[0.75, 0.03, 0.03], [0.85, 0.5, 0.1], [0.5, 0.58, 0.75], [0.75, 0.03, 0.03]][i % 4], 1)); });
  for (let i = 0; i < 11; i++) {
    const a = -2.5 + i * 0.4 + roll() * 0.12, r = 3.3 + roll() * 1.5, [w, h, d] = [0.6 + roll() * 0.7, 0.4 + roll() * 0.6, 0.6 + roll() * 0.5], face = roll() * 3, x = Math.sin(a + 0.6) * r, z = Math.cos(a + 0.6) * r, floor = hill(AT.x + x, AT.z + z) - foot + h / 2 - 0.03;
    const [box, tie] = [[[0.62, 0.05, 0.06], [0.9, 0.72, 0.4]], [[0.07, 0.26, 0.16], [0.75, 0.08, 0.07]], [[0.12, 0.17, 0.5], [0.8, 0.8, 0.85]], [[0.8, 0.74, 0.62], [0.62, 0.05, 0.06]]][i % 4];
    const put = (shape: T.BufferGeometry, color: number[], polish: number) => things.push(painted(shape.rotateY(face).translate(x, floor, z), color, polish));
    put(new T.BoxGeometry(w, h, d), box, 0.2); put(new T.BoxGeometry(w * 0.16, h + 0.015, d + 0.015), tie, 0.5); put(new T.BoxGeometry(w + 0.015, h + 0.01, d * 0.16), tie, 0.5);
    for (const side of [-1, 1]) put(new T.TorusGeometry(0.1, 0.03, 5, 10).scale(1.3, 0.8, 1).rotateY(side * 0.5).translate(side * 0.12, h / 2 + 0.07, 0), tie, 0.5);
    put(new T.BoxGeometry(w * 0.96, 0.05, d * 0.96).translate(0, h / 2 + 0.01, 0), [0.6, 0.66, 0.77], 0);
  }
  const trim = new T.Mesh(mergeGeometries(things.map(thing => { thing.deleteAttribute('uv'); return thing; })), new T.ShaderMaterial({
    uniforms: { base: { value: base }, flash: light.flash }, vertexShader: 'uniform vec3 base; attribute vec4 paint; varying vec3 vAt, vN; varying vec4 vPaint; void main() { vAt = position + base; vN = normal; vPaint = paint; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: `uniform vec3 flash; varying vec3 vAt, vN; varying vec4 vPaint; ${haze}
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), r = reflect(-v, n); float rim = pow(max(1. - max(dot(n, v), 0.), 0.), 3.), glint = pow(max(dot(r, normalize(vec3(-.5, .25, .8))), 0.), 60.) + .6 * pow(max(dot(r, normalize(vec3(.7, .5, .3))), 0.), 90.);
        vec3 lamp = ${warm} * (.75 + .5 * n.z) + vec3(.09, .11, .19) * (.5 + .5 * n.y) + vec3(.22, .13, .06) + flash * .5, sky = mix(vec3(.05, .05, .09), vec3(.6, .26, .3), smoothstep(-.1, .35, r.y) * smoothstep(1., .4, r.y));
        gl_FragColor = vec4(hazy(vPaint.rgb * lamp * 1.5 + vPaint.a * (sky * (.18 + .8 * rim) * mix(vec3(1.), vPaint.rgb * 2., .5) + vec3(1., .72, .42) * glint * 2.2), vAt), 1.);
      }`,
  })); trim.frustumCulled = false; all.add(trim);
  const points: number[] = [], sides: number[] = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.34 : 0.86; points.push(Math.sin(a) * r, Math.cos(a) * r, 0); } points.push(0, 0, 0.2, 0, 0, -0.2);
  for (let i = 0; i < 10; i++) sides.push(i, 10, (i + 1) % 10, i, (i + 1) % 10, 11);
  const star = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3)).setIndex(sides), new T.ShaderMaterial({
    uniforms: { time }, side: T.DoubleSide, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float time; varying vec3 p; void main() { float a = atan(p.x, p.y) / 6.28319 * 10., facet = step(.5, fract(a * .5)); gl_FragColor = vec4(vec3(1.9, 1.12, .34) * (1.5 + 1.1 * facet) * (.92 + .08 * sin(time * 1.9)), 1.); }',
  })); star.position.copy(base).add(new T.Vector3(0, HIGH + 0.25, 0)); star.rotation.y = Math.atan2(-AT.x, 6 - AT.z); all.add(star);

  // Its light on the snow around it.
  const pool = new T.Mesh(new T.CircleGeometry(9.5, 40).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: { base: { value: base } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform vec3 base; varying vec2 on; varying float up; void main() { on = position.xz / 9.5; vec3 at = position + base; gl_Position = projectionMatrix * viewMatrix * vec4(at + vec3(0., .5 * dot(on, on) * smoothstep(0., -1., on.y) + .05, 0.), 1.); }`,
    fragmentShader: 'varying vec2 on; void main() { float r = length(on), k = max(0., 1. - r); gl_FragColor = vec4(vec3(.42, .21, .075) * k * k * smoothstep(.0, .34, r), 1.); }',
  })); pool.renderOrder = 6; pool.material.depthTest = true; all.add(pool);
  return { mesh: all, top: star.position.clone(), base };
}
