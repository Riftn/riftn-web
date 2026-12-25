import * as T from 'three';
import { haze, nowhere, type Lights } from './light';
import { shine, type Stones } from './stone';
import { MIRROR } from './crowd';

/** A kind of tree: its trunk and great limbs (f), the thin ones (g), the clumps of leaves on it (middle, half across, half up, outward, depth, picture), and where bulbs hang. */
export type Kind = { p: number[][]; n: number[][]; u: number[][]; f: number[][]; g: number[][]; middle: number[]; reach: number; cards: number[][]; bulbs: number[][] };
export type Tree = [x: number, y: number, z: number, size: number, turn: number, near: 0 | 1];

/** share: how many of the leaves. wood: 2 all of it, 1 only what shows from far away, 0 none, for a bush. */
function grown({ p, n, u, f, g, cards }: Kind, share: number, wood: 0 | 1 | 2) {
  const spots: number[] = p.flat(), ways: number[] = n.flat(), uv: number[] = u.flat(), kinds: number[] = p.flatMap(() => [0, 1]), across: number[] = p.flatMap(() => [0, 1, 0]), index: number[] = [...wood ? f.flat() : [], ...wood > 1 ? g.flat() : []];
  const many = Math.round(cards.length * share), grow = Math.sqrt(1 / share) * 0.96;
  for (const [cx, cy, cz, sx, sy, sz, ux, uy, uz, nx, ny, nz, open, sheet] of cards.slice(0, many)) {
    const base = spots.length / 3, fx = sy * uz - sz * uy, fy = sz * ux - sx * uz, fz = sx * uy - sy * ux, long = Math.hypot(fx, fy, fz);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      spots.push(cx + (sx * a + ux * b) * grow, cy + (sy * a + uy * b) * grow, cz + (sz * a + uz * b) * grow);
      ways.push(nx + (sx * a + ux * b) * 0.35, ny + (sy * a + uy * b) * 0.35, nz + (sz * a + uz * b) * 0.35);
      uv.push((sheet % 2 + (a + 1) / 2) / 2, (Math.floor(sheet / 2) + (1 - b) / 2) / 2); kinds.push(1, open); across.push(fx / long, fy / long, fz / long);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(spots, 3)); shape.setAttribute('normal', new T.Float32BufferAttribute(ways, 3));
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); shape.setAttribute('kind', new T.Float32BufferAttribute(kinds, 2)); shape.setAttribute('across', new T.Float32BufferAttribute(across, 3)); shape.setIndex(index);
  return shape;
}

export function trees(scene: T.Scene, shared: Stones, light: Lights, { kinds, wood, leaves, fine }: { kinds: Kind[]; wood: Tree[]; leaves: T.Texture; fine: boolean }) {
  const many = light.places.length, holo = { places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches } };
  const material = new T.ShaderMaterial({
    uniforms: { ...shared, ...holo, leaves: { value: leaves } }, side: T.DoubleSide, alphaToCoverage: true,
    vertexShader: `
      uniform float time; uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}];
      attribute vec2 kind; attribute vec4 stand; attribute vec4 warm; varying vec3 vAt, vN, vLight; varying vec2 vUv; varying vec4 vKind; varying float vThin;
      attribute vec3 across;
      void main() {
        float c = cos(warm.w), s = sin(warm.w); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec3 p = position;
        // A trunk spreads into its roots.
        if (kind.x < .5) p.xz *= 1. + exp(-max(p.y, 0.) * 4.5) * (.75 + .35 * sin(atan(p.x, p.z) * 5. + stand.x));
        // The whole crown leans a little, and every clump rustles by itself.
        float sway = p.y * p.y * .0022; p.xz += sway * vec2(sin(time * .7 + stand.x), cos(time * .55 + stand.z)); if (kind.x > .5) p += .035 * vec3(sin(time * 2.1 + p.y * 3. + stand.x), sin(time * 1.7 + p.x * 4.), cos(time * 1.9 + p.z * 3.));
        vec3 at = turn * p * stand.w + stand.xyz, n = normalize(turn * normal);
        // One lamp in the grass shines up into each tree.
        vec3 up = vec3(.5, .3, .5) - p; float far = length(up); vec3 light = vec3(1., .56, .24) * step(.01, warm.x) * ((kind.x > .5 ? 17. : 9.) / (1. + far * far * .42)) * (.3 + .7 * max(dot(normal, up / far), 0.));
        light += warm.rgb * (.55 + .45 * -n.y) * .7 + vec3(.1, .135, .24) * (.5 + .5 * n.y) + vec3(.42, .2, .15) * max(dot(n, vec3(0., .3, -.95)), 0.) * .5;
        // The last of the sun comes through the thin leaves at the rim.
        light += vec3(.62, .27, .2) * pow(1. - abs(dot(n, normalize(cameraPosition - at))), 2.) * (kind.x > .5 ? .55 : .1) * smoothstep(-20., -60., at.z - abs(at.x) * .35);
        for (int i = 0; i < ${many}; i++) if (places[i].w > .01) { vec3 to = places[i].xyz - at; float d = length(to); light += tints[i] * places[i].w * 1.5 / (1. + pow(d / reaches[i], 2.) * 3.) * max(0., 1. - d / (reaches[i] * 5.)) * (.4 + .6 * max(dot(n, to / d), 0.)); }
        vThin = kind.x > .5 ? smoothstep(.12, .42, abs(dot(turn * across, normalize(cameraPosition - at)))) : 1.; vAt = at; vN = n; vLight = light; vUv = uv; vKind = vec4(kind, fract(stand.x * 7.13 + stand.z * 3.7), p.y); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      precision highp sampler2DArray; uniform sampler2DArray stones; uniform sampler2D leaves; varying vec3 vAt, vN, vLight; varying vec2 vUv; varying vec4 vKind; varying float vThin; ${haze} ${shine}
      void main() {
        vec3 c; float solid = 1., away = distance(cameraPosition, vAt);
        if (vKind.x < .5) c = texture(stones, vec3(vUv, 6.)).rgb * 1.1 * mix(.5, 1., smoothstep(0., .6, vKind.w));
        else {
          vec4 leaf = texture2D(leaves, vUv); solid = clamp((leaf.a * vThin - .4) / max(fwidth(leaf.a), .1) + .5, 0., 1.); // a clump seen from its edge would be a blade
          if (solid < .06) discard;
          // Autumn: some trees are still green, some have turned gold, a few are nearly red, and none of them evenly.
          float turned = smoothstep(.38, .62, vKind.z + .28 * (cloudy(vAt.xz * .9 + vAt.y * .7) - .5)), red = smoothstep(.8, .95, vKind.z + .2 * (cloudy(vAt.zy * 1.1) - .5)), bright = dot(leaf.rgb, vec3(.3, .6, .1));
          vec3 green = leaf.rgb * mix(vec3(1.05, 1., .8), vec3(.72, .95, .8), fract(vKind.z * 5.)), gold = mix(vec3(1.75, .92, .16), vec3(1.7, .5, .13), red) * bright;
          c = mix(green, gold, turned) * mix(.13, 1.2, vKind.y);
        }
        gl_FragColor = vec4(hazy(c * vLight, away), solid);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const bulb = new T.ShaderMaterial({
    uniforms: { time: shared.time, size: { value: 700 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time, size; attribute vec4 stand; attribute float turn; varying vec3 c;
      void main() { float a = cos(turn), s = sin(turn); vec3 at = mat3(a, 0., -s, 0., 1., 0., s, 0., a) * position * stand.w + stand.xyz; vec4 q = viewMatrix * vec4(at, 1.); gl_Position = projectionMatrix * q;
        float r = size * .21 / -q.z, blink = .72 + .28 * sin(time * 1.4 + position.x * 40. + position.y * 23.); gl_PointSize = clamp(r, 2.5, 40.); c = vec3(1., .62, .27) * 9. * blink * min(1., r / 4.); }`,
    fragmentShader: 'varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * (exp(-d * d * 14.) + .06 * max(0., 1. - d)), 1.); }',
  });
  const lit = nowhere();
  const plant = (kind: Kind, some: Tree[], share: number, wood: 0 | 1 | 2, near: boolean, layers: number[]) => {
    if (!some.length) return;
    const shape = grown(kind, share, wood), stand = new Float32Array(some.length * 4), warm = new Float32Array(some.length * 4);
    some.forEach(([x, y, z, size, turn], i) => { stand.set([x, y, z, size], i * 4); light.at(x, z, lit); warm.set([near ? lit.warm.r + 0.02 : 0, lit.warm.g, lit.warm.b, turn], i * 4); });
    shape.setAttribute('stand', new T.InstancedBufferAttribute(stand, 4)); shape.setAttribute('warm', new T.InstancedBufferAttribute(warm, 4)); shape.instanceCount = some.length;
    const mesh = new T.Mesh(shape, material); mesh.frustumCulled = false; layers.forEach((layer, i) => i ? mesh.layers.enable(layer) : mesh.layers.set(layer)); scene.add(mesh);
  };
  kinds.forEach((kind, k) => {
    const mine = wood.filter((_, i) => i % kinds.length === k), near = mine.filter(tree => tree[5]), away = mine.filter(tree => !tree[5] && tree[1] > 0), bushes = mine.filter(tree => tree[1] <= 0);
    plant(kind, near, fine ? 1 : 0.55, fine ? 2 : 1, true, [0]); plant(kind, away, fine ? 0.6 : 0.35, 1, false, [0]); plant(kind, bushes, fine ? 0.4 : 0.25, 0, false, [0]); plant(kind, near, 0.14, 1, true, [MIRROR]);
    const lights = new T.InstancedBufferGeometry(); lights.setAttribute('position', new T.Float32BufferAttribute(kind.bulbs.slice(0, fine ? 200 : 90).flat(), 3)); lights.instanceCount = near.length;
    lights.setAttribute('stand', new T.InstancedBufferAttribute(new Float32Array(near.flatMap(([x, y, z, s]) => [x, y, z, s])), 4)); lights.setAttribute('turn', new T.InstancedBufferAttribute(new Float32Array(near.map(tree => tree[4])), 1));
    const points = new T.Points(lights, bulb); points.frustumCulled = false; points.renderOrder = 7; scene.add(points);
  });
  return { pixels: (high: number) => { bulb.uniforms.size.value = high; } };
}
