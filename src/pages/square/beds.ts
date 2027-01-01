import * as T from 'three';
import { covered, ground, hill } from './ground';
import { haze, type Lights } from './light';
import { shine } from './stone';
import { seasonal, winter } from './season';
import type { Kind, Tree } from './trees';

/** The benches stand on sixteen spokes round the square, the first of them a touch past straight ahead. Behind each lies a bed of flowers. */
const SPOKE = Math.PI / 8, FIRST = 0.02, OUT = 1.119, LONG = 3.2, HALF = 0.66, PACE = 36;
/** Chrysanthemums and asters, what a park puts out in autumn, and hellebores and red berries for the winter. */
const COLORS = winter ? [[0.8, 0.78, 0.72], [0.62, 0.03, 0.04], [0.74, 0.42, 0.5], [0.62, 0.03, 0.04], [0.8, 0.78, 0.72]] : [[0.74, 0.69, 0.6], [0.8, 0.43, 0.05], [0.44, 0.18, 0.66], [0.56, 0.075, 0.05], [0.8, 0.31, 0.44]];

/** The lit crowns throw some of their light back down on the ring of grass below them. */
export const BENEATH = 'vec3 beneath(float out_) { return vec3(.62, .33, .12) * smoothstep(1.07, 1.2, out_) * smoothstep(1.62, 1.36, out_); }';
/** For the lawn: where the beds lie, the soil in them and their flowers from far away, and the leaves that came down round every tree. */
export const planted = `
  uniform sampler2D carpet;
  /** x: how far inside a bed, in paces. y: which colour grows there. z: how dark it is under the bench in front of it. */
  vec3 bed(vec2 p, vec2 q, float out_) {
    if (p.y < -38. && abs(p.x) < 20.) return vec3(-9., 0., 0.);
    float a = (atan(q.x, q.y) - ${FIRST}) / ${SPOKE.toFixed(5)} + .5, along = (fract(a) - .5) * ${(SPOKE * PACE).toFixed(3)};
    return vec3(${HALF} - length(vec2(max(abs(along) - ${LONG}, 0.), (out_ - ${OUT}) * 34.)), mod(mod(floor(a), 16.) * 3. + (along < -1.25 ? 0. : along < 1.25 ? 1. : 2.) * 2., 5.), smoothstep(.62, .12, length(vec2(max(abs(along) - .72, 0.), (out_ - 1.075) * 34.))));
  }
  vec3 bloom(float which) { return ${COLORS.slice(0, -1).map((c, i) => `which < ${i}.5 ? vec3(${c.join(', ')}) : `).join('')}vec3(${COLORS[COLORS.length - 1].join(', ')}); }
  /** One small thing in every square of a grid whose rows have slipped, turned any way: how much of it covers this dot, and two throws of a dice for it. */
  vec3 flake(vec2 p, float soft, float size) {
    p.x += 9. * grain(vec2(floor(p.y), 3.3)); vec2 i = floor(p), f = fract(p) - .5; float h = grain(i + 31.7), k = grain(i * 1.3 + 7.1), s = k * 6.283, c = cos(s); s = sin(s); f -= (vec2(h, fract(k * 7.)) - .5) * .28; f = mat2(c, s, -s, c) * f;
    return vec3(smoothstep(size + soft, size - soft, length(f * vec2(1., 1.45)) + .05 * cos(atan(f.y, f.x) * 5.)), h, k);
  }
  ${BENEATH}`;

/** What the trees have dropped: the colour, and how thick it lies. */
export function carpet(kinds: Kind[], wood: Tree[], [west, east, far, near]: number[]) {
  const w = 120, h = 96, data = new Uint8Array(w * h * 4), sum = new Float32Array(w * h * 4), wide = (east - west) / w, deep = (near - far) / h;
  wood.forEach(([x, y, z, size], i) => {
    if (y <= 0) return;
    const reach = kinds[i % kinds.length].reach * size * 1.15, [r, g, b, many] = turned(x, z), span = reach * 1.6;
    for (let row = Math.max(0, Math.floor((z - span - far) / deep)); row < h && far + row * deep < z + span; row++) for (let col = Math.max(0, Math.floor((x - span - west) / wide)); col < w && west + col * wide < x + span; col++) {
      const d = Math.hypot(west + (col + 0.5) * wide - x, far + (row + 0.5) * deep - z) / reach, k = Math.exp(-d * d * 2.6), at = (row * w + col) * 4;
      sum[at] += r * k; sum[at + 1] += g * k; sum[at + 2] += b * k; sum[at + 3] = 1 - (1 - sum[at + 3]) * (1 - many * k);
    }
  });
  for (let at = 0; at < sum.length; at += 4) { const most = Math.max(sum[at], sum[at + 1], sum[at + 2], 1e-4); for (let i = 0; i < 3; i++) data[at + i] = sum[at + i] / most * 255; data[at + 3] = Math.min(1, sum[at + 3]) * 255; }
  const map = new T.DataTexture(data, w, h); map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true;
  return map;
}
/** The colour a tree has turned, as trees.ts paints it, and how much it has let go of. */
export function turned(x: number, z: number): [number, number, number, number] {
  const wave = x * 7.13 + z * 3.7, own = wave - Math.floor(wave);
  return own > 0.86 ? [0.8, 0.17, 0.05, 0.95] : own > 0.5 ? [0.85, 0.47, 0.07, 0.95] : [0.6, 0.5, 0.12, 0.4];
}

/** The flowers themselves, for whoever comes near them. From further away the lawn shows their colours. */
export function beds(scene: T.Scene, light: Lights, benches: number[][], { fallen, field, fine }: { fallen: T.Texture; field: { value: T.Vector4 }; fine: boolean }) {
  const FAR = 24, many = light.places.length, spots: number[] = [], ways: number[] = [], parts: number[] = [], close: number[] = [], rough: number[] = [];
  // One plant: a cushion of leaves with a head on every side of it. parts: how far out on a petal, and which head.
  const heads = fine ? 11 : 7, points = fine ? 15 : 6; // five broad petals with a notch between them, or something round
  for (let i = 0; i < heads; i++) {
    const up = 1 - (i + 0.4) / heads * 0.86, flat = Math.sqrt(1 - up * up), a = i * 2.4, n = new T.Vector3(Math.sin(a) * flat, up, Math.cos(a) * flat), side = new T.Vector3(0.3, 1, 0.1).cross(n).normalize(), over = side.clone().cross(n), base = spots.length / 3, size = 0.047 + 0.011 * Math.sin(i * 5);
    const at = n.clone().multiply(new T.Vector3(0.16, 0.17, 0.16)).add(new T.Vector3(0, 0.1, 0)), put = (p: T.Vector3, r: number) => { spots.push(p.x, p.y, p.z); ways.push(n.x, n.y, n.z); parts.push(r, i / heads); };
    put(at.clone().addScaledVector(n, -0.008), 0);
    for (let j = 0; j < points; j++) { const b = j / points * Math.PI * 2, r = fine ? [0.62, 1, 1][j % 3] : 1; put(at.clone().addScaledVector(side, Math.cos(b) * size * r).addScaledVector(over, Math.sin(b) * size * r).addScaledVector(n, 0.012 * r), r); close.push(base, base + 1 + j, base + 1 + (j + 1) % points); if (fine ? j % 3 : !(j % 2)) rough.push(base, base + 1 + j, base + 1 + (j + (fine ? j % 3 : 2)) % points); }
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3, base = spots.length / 3, lean = 0.13 + 0.09 * (i % 3) / 2, tall = 0.24 - 0.05 * (i % 3);
    for (const [s, r, y] of [[-0.05, 0.03, 0], [0.05, 0.03, 0], [0, lean, tall]]) { spots.push(Math.sin(a) * r + Math.cos(a) * s, y, Math.cos(a) * r - Math.sin(a) * s); ways.push(Math.sin(a) * 0.5, 0.8, Math.cos(a) * 0.5); parts.push(-1 - y * 4, 0); }
    for (const index of [close, rough]) index.push(base, base + 1, base + 2);
  }
  // Five steps away nobody can count the petals.
  const [full, half] = [close, rough].map(index => new T.Uint16BufferAttribute(index, 1)), position = new T.Float32BufferAttribute(spots, 3), way = new T.Float32BufferAttribute(ways, 3), part = new T.Float32BufferAttribute(parts, 2), material = new T.ShaderMaterial({
    uniforms: { fallen: { value: fallen }, field, flash: light.flash, places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches } }, side: T.DoubleSide,
    vertexShader: `
      uniform sampler2D fallen; uniform vec4 field; uniform vec3 flash; uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}];
      attribute vec3 way; attribute vec2 part; attribute vec4 spot; attribute vec3 tint; varying vec3 c; ${haze} ${shine}
      void main() {
        float away = distance(cameraPosition, spot.xyz), turn = spot.w * 40., s = sin(turn), k = cos(turn), size = (.8 + .5 * fract(spot.w * 9.7)) * smoothstep(${FAR}., 15., away); mat3 round_ = mat3(k, 0., -s, 0., 1., 0., s, 0., k);
        vec3 own_ = position;${seasonal(' vec3 heart = way * vec3(.17, .19, .17) + vec3(0., .1, 0.); float lid = part.x >= 0. ? step(.62, way.y) * step(.3, fract(spot.w * 23.1 + part.y * 5.)) : 0.; if (part.x >= 0.) own_ = heart + (position - heart) * (lid > .5 ? 1.75 : tint.r > tint.g * 4. ? .4 : .74) + vec3(0., .012 * lid, 0.);')} vec3 at = round_ * own_ * size + spot.xyz, n = round_ * way, light = texture2D(fallen, (spot.xz - field.xy) / field.zw).rgb; light *= light * 2.; light *= 1.12 + .75 * smoothstep(.18, 1.1, light.r); light *= .62 + .5 * n.y; light += flash * .55 + vec3(.02, .024, .04);
        for (int i = 0; i < ${many}; i++) { vec3 to = places[i].xyz - at; float d = length(to), r = d / reaches[i]; if (r < 4.5 && places[i].w > .01) light += tints[i] * places[i].w * 1.1 / (1. + r * r * 3.) * (1. - r / 4.5) * (.35 + .65 * max(dot(n, to / d), 0.)); }
        float own = fract(spot.w * 17.3 + part.y * 7.); vec3 petal = tint * mix(.42, 1.12, part.x) * (.78 + .4 * own) + vec3(.1, .07, 0.) * step(part.x, .1);${seasonal(' petal = mix(petal, vec3(.6, .67, .8) * (.86 + .14 * part.x), max(lid, smoothstep(.45, .95, n.y) * step(.7, own)));')}
        c = hazy((part.x < 0. ? ${seasonal('vec3(.03, .1, .045)', 'vec3(.06, .125, .035)')} * (-part.x - .45) : petal) * light * 1.15, at); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `varying vec3 c; void main() { gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const pace = fine ? 0.255 : 0.37, rows = fine ? 2 : 1, all = benches.map(([bx, bz]) => {
    const middle = Math.round((Math.atan2(bx / ground.rx, (bz - ground.z) / ground.rz) - FIRST) / SPOKE), own: number[] = [], tints: number[] = [], loose = () => (Math.random() - 0.5) * pace * 0.5;
    for (let row = -rows; row <= rows; row++) for (let k = -20; k <= 20; k++) {
      const along = (k + (row & 1) / 2) * pace * 1.06 + loose(), over = row * pace * 0.94 + loose();
      if (Math.hypot(Math.max(Math.abs(along) - LONG, 0), over) > HALF - 0.12) continue;
      const a = middle * SPOKE + FIRST + along / PACE, out = OUT + over / 34, x = Math.sin(a) * ground.rx * out, z = ground.z + Math.cos(a) * ground.rz * out, tint = COLORS[(((middle + 16) % 16) * 3 + (along < -1.25 ? 0 : along < 1.25 ? 1 : 2) * 2) % 5];
      if (covered(x, z)) continue;
      own.push(x, hill(x, z) - 0.01, z, Math.random()); tints.push(...tint);
    }
    const shape = new T.InstancedBufferGeometry(), a = middle * SPOKE + FIRST, x = Math.sin(a) * ground.rx * OUT, z = ground.z + Math.cos(a) * ground.rz * OUT;
    shape.setAttribute('position', position); shape.setAttribute('way', way); shape.setAttribute('part', part); shape.setIndex(half); shape.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(own), 4)); shape.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(tints), 3));
    shape.instanceCount = own.length / 4; shape.boundingSphere = new T.Sphere(new T.Vector3(x, 0.3, z), 4.6);
    const mesh = new T.Mesh(shape, material); mesh.visible = false; scene.add(mesh); return { mesh, shape, x, z };
  });
  return { see(eye: T.Vector3) { for (const { mesh, shape, x, z } of all) { const away = Math.hypot(eye.x - x, eye.z - z); mesh.visible = away < FAR + 4; shape.setIndex(away < 9 ? full : half); } } };
}
