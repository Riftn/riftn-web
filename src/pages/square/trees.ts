import * as T from 'three';
import { FROM, haze, nowhere, thin, type Lights } from './light';
import { shine, type Stones } from './stone';
import { MIRROR } from './crowd';
import { festive, seasonal } from './season';

/** A kind of tree: its trunk and great limbs (f), the thin ones (g), the clumps of leaves on it (middle, half across, half up, outward, depth, picture), and where bulbs hang. */
export type Kind = { p: number[][]; n: number[][]; u: number[][]; f: number[][]; g: number[][]; middle: number[]; reach: number; cards: number[][]; bulbs: number[][] };
export type Tree = [x: number, y: number, z: number, size: number, turn: number, near: 0 | 1];

/** share: how many of the leaves. wood: 2 all of it, 1 only what shows from far away, 0 none, for a bush. */
function grown({ p, n, u, f, g, cards }: Kind, share: number, wood: 0 | 1 | 2) {
  const spots: number[] = p.flat(), ways: number[] = n.flat(), uv: number[] = u.flat(), kinds: number[] = p.flatMap(() => [0, 1]), outs: number[] = p.flatMap(() => [0, 0, 0]), across: number[] = p.flatMap(() => [0, 1, 0]), index: number[] = [...wood ? f.flat() : [], ...wood > 1 ? g.flat() : []];
  const many = Math.round(cards.length * share), grow = Math.sqrt(1 / share) * 0.96;
  for (const [cx, cy, cz, sx, sy, sz, ux, uy, uz, nx, ny, nz, open, sheet] of cards.slice(0, many)) {
    const base = spots.length / 3, fx = sy * uz - sz * uy, fy = sz * ux - sx * uz, fz = sx * uy - sy * ux, long = Math.hypot(fx, fy, fz);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      spots.push(cx + (sx * a + ux * b) * grow, cy + (sy * a + uy * b) * grow, cz + (sz * a + uz * b) * grow);
      ways.push(nx + (sx * a + ux * b) * 0.35, ny + (sy * a + uy * b) * 0.35, nz + (sz * a + uz * b) * 0.35);
      uv.push((sheet % 2 + (a + 1) / 2) / 2, (Math.floor(sheet / 2) + (1 - b) / 2) / 2); kinds.push(1, open); outs.push(nx, ny, nz); across.push(fx / long, fy / long, fz / long);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(spots, 3)); shape.setAttribute('normal', new T.Float32BufferAttribute(ways, 3));
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); shape.setAttribute('kind', new T.Float32BufferAttribute(kinds, 2)); shape.setAttribute('across', new T.Float32BufferAttribute(across, 3)); shape.setAttribute('outward', new T.Float32BufferAttribute(outs, 3)); shape.setIndex(index);
  return shape;
}

/** Around Christmas the lights go round the trunk as well, from the roots to the first fork. */
function wound({ p, f }: Kind, apart: number) {
  const bark = [...new Set(f.flat())].map(i => p[i]), rings = [0.3, 0.9, 1.5, 2.1].map(high => {
    const ring = bark.filter(spot => Math.abs(spot[1] - high) < 0.16), x = ring.reduce((sum, spot) => sum + spot[0], 0) / ring.length, z = ring.reduce((sum, spot) => sum + spot[2], 0) / ring.length;
    return [x, z, ring.reduce((sum, spot) => sum + Math.hypot(spot[0] - x, spot[2] - z), 0) / ring.length];
  });
  const spots: number[][] = [];
  for (let high = 0.42, a = 0; high < 2.1;) {
    const at = (high - 0.3) / 0.6, i = Math.min(2, Math.floor(at)), [x, z, wide] = rings[i].map((value, k) => value + (rings[i + 1][k] - value) * (at - i)), out = wide * 1.07 + 0.012, step = apart / out;
    spots.push([x + Math.sin(a) * out, high, z + Math.cos(a) * out]); a += step; high += 0.17 * step / 6.283;
  }
  return spots;
}

export function trees(scene: T.Scene, shared: Stones, light: Lights, { kinds, wood, leaves, fine }: { kinds: Kind[]; wood: Tree[]; leaves: T.Texture; fine: boolean }) {
  const many = light.places.length, holo = { places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches }, flash: light.flash };
  const material = new T.ShaderMaterial({
    uniforms: { ...shared, ...holo, leaves: { value: leaves } }, side: T.DoubleSide, alphaToCoverage: true,
    vertexShader: `
      uniform float time; uniform vec3 flash; uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}];
      attribute vec2 kind; attribute vec4 stand; attribute vec4 warm; attribute vec3 across, outward; varying vec3 vPlain, vTurned; varying vec3 vAt; varying vec4 vLeaf; ${shine}
      void main() {
        float c = cos(warm.w), s = sin(warm.w); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec3 p = position;
        // A trunk spreads into its roots.
        vec3 out_ = normal;
        if (kind.x < .5) {
          float foot = exp(-max(p.y + .06, 0.) * 5.2), a = atan(p.x, p.z) * 5. + stand.x + .8 * sin(atan(p.x, p.z) * 2. + stand.z), root = .5 + .5 * sin(a);
          p.xz *= 1. + foot * (.42 + 1.05 * root * root); out_ = normalize(out_ + foot * (vec3(-out_.z, 0., out_.x) * -2.2 * root * cos(a) + vec3(0., .9, 0.)));
        }
        // The whole crown leans a little, and every clump rustles by itself.
        float sway = p.y * p.y * .0022; p.xz += sway * vec2(sin(time * .7 + stand.x), cos(time * .55 + stand.z)); if (kind.x > .5) p += .035 * vec3(sin(time * 2.1 + p.y * 3. + stand.x), sin(time * 1.7 + p.x * 4.), cos(time * 1.9 + p.z * 3.));
        vec3 at = turn * p * stand.w + stand.xyz, n = normalize(turn * out_);
        // The far side of a crown lies behind its near side, so a clump that points well away from you is not drawn at all.
        float turned_ = kind.x > .5 ? dot(turn * outward, normalize(cameraPosition - stand.xyz - vec3(0., 4. * stand.w, 0.))) : 1.; if (turned_ < -.55) { gl_Position = vec4(2., 2., 2., 1.); return; }
        // One lamp in the grass shines up into each tree.
        vec3 up = vec3(.5, .3, .5) - p; float far = length(up); vec3 light = vec3(1., .56, .24) * step(.01, warm.x) * ((kind.x > .5 ? 17. : 9.) / (1. + far * far * .42)) * (.3 + .7 * max(dot(out_, up / far), 0.));
        light += warm.rgb * (.55 + .45 * -n.y) * .7 + vec3(.1, .135, .24) * (.5 + .5 * n.y) + vec3(.42, .2, .15) * max(dot(n, vec3(0., .3, -.95)), 0.) * .5;
        // The last of the sun comes through the thin leaves at the rim.
        light += vec3(.62, .27, .2) * pow(max(1. - abs(dot(n, normalize(cameraPosition - at))), 0.), 2.) * (kind.x > .5 ? .55 : .1) * smoothstep(-20., -60., at.z - abs(at.x) * .35);
        for (int i = 0; i < ${many}; i++) if (places[i].w > .01) { vec3 to = places[i].xyz - at; float d = length(to), r = d / reaches[i]; if (r < 5.) light += tints[i] * places[i].w * 1.5 / (1. + r * r * 3.) * (1. - r * .2) * (.4 + .6 * max(dot(n, to / d), 0.)); }
        light += flash * (.2 + .8 * max(dot(n, ${FROM}), 0.)); vAt = at; vLeaf = vec4(uv, kind.x, 1.);
        // Leaves lie five deep in places, so all that can be worked out by the corner of a leaf is not worked out again for every dot of it.
        if (kind.x < .5) { vPlain = light * 1.1 * mix(.5, 1., smoothstep(0., .6, p.y)); vTurned = vec3(0.); }
        else {
          // Autumn: some trees are still green, some have turned gold, a few are nearly red, and none of them evenly.
          float own = fract(stand.x * 7.13 + stand.z * 3.7), gone = smoothstep(.38, .62, own + .28 * (cloudy(at.xz * .9 + at.y * .7) - .5)), red = smoothstep(.8, .95, own + .2 * (cloudy(at.zy * 1.1) - .5));
          light *= mix(.13, 1.2, kind.y); vPlain = light * mix(vec3(1.05, 1., .8), vec3(.72, .95, .8), fract(own * 5.)) * (1. - gone); vTurned = light * mix(vec3(1.75, .92, .16), vec3(1.7, .5, .13), red) * gone;
          ${seasonal(`// Snow lies on top of every clump, and what hangs below it is dark: a few trees kept their green, the others their last brown leaves.
          float top = clamp(.5 + .62 * n.y + .55 * (cloudy(at.xz * 1.7 + at.y * 1.3) - .5), 0., 1.) * mix(.55, 1., kind.y);
          float rime = .1 + .26 * smoothstep(.3, .7, cloudy(at.xz * 2.3 - at.y * 1.9)); // frost on what hangs below, more here than there
          vPlain = light * (own > .45 ? vec3(.86, .44, .34) : vec3(.36, .52, .56)) * (1. - .75 * top) * (1. - rime); vTurned = (light * .92 + vec3(.014, .02, .036)) * vec3(1.08, 1.22, 1.36) * max(top * top, rime);`)}
          vLeaf.w = smoothstep(.2, .55, abs(dot(turn * across, normalize(cameraPosition - at)))) * smoothstep(-.55, -.35, turned_);
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      precision highp sampler2DArray; uniform sampler2DArray stones, leans; uniform sampler2D leaves; varying vec3 vPlain, vTurned; varying vec3 vAt; varying vec4 vLeaf; ${haze} ${thin}
      void main() {
        // Slopes are taken up here, because one taken inside a branch makes some cards run both sides of it for every dot.
        vec3 c; float solid = 1.; vec2 gx = dFdx(vLeaf.xy), gy = dFdy(vLeaf.xy);
        if (thin(vAt, 1.6, vLeaf.z < .5 ? 2.9 : 4.2)) discard;
        if (vLeaf.z < .5) {
          // The lamp in the grass shines up the trunk, so whatever faces down catches it and the cracks stay dark.
          vec3 on = vec3(vLeaf.xy * 2., 6.), lean = textureGrad(leans, on, gx * 2., gy * 2.).xyz * 2. - 1.; float near = smoothstep(26., 6., distance(cameraPosition, vAt));
          c = textureGrad(stones, on, gx * 2., gy * 2.).rgb * vPlain * mix(1., clamp(.9 - lean.y * 1.3 + lean.x * .5, .25, 2.2), near);
        } else {
          vec2 size = vec2(textureSize(leaves, 0)); float dots = sqrt(max(dot(gx * size, gx * size), dot(gy * size, gy * size)));
          vec4 leaf = textureGrad(leaves, vLeaf.xy, gx, gy); solid = clamp((leaf.a * vLeaf.w - .4) / clamp(dots * .3, .1, .35) + .5, 0., 1.); // a clump seen from its edge would be a blade
          if (solid < .06) discard;
          c = vec3(leaf.r, leaf.g * .86, leaf.g * .3) * .86 * vPlain${seasonal(' + (.3 + .75 * dot(leaf.rg, vec2(.34, .61))) * vTurned;', ' + dot(leaf.rg, vec2(.34, .61)) * vTurned * mix(vec3(1.12, .66, .7), vec3(.95, 1.3, 1.2), sqrt(leaf.b)); // blue says how far this one leaf has turned')}
        }
        gl_FragColor = vec4(hazy(c, vAt), solid);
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
  const lit = nowhere(), stands: ((eye: T.Vector3) => void)[] = [], view = new T.Frustum(), lens = new T.Matrix4(), ball = new T.Sphere();
  const plant = (kind: Kind, some: Tree[], share: number, wood: 0 | 1 | 2, near: boolean, layers: number[], order = 1) => {
    if (!some.length) return;
    const shape = grown(kind, share, wood), stand = new Float32Array(some.length * 4), warm = new Float32Array(some.length * 4);
    some.forEach(([x, y, z, size, turn], i) => { stand.set([x, y, z, size], i * 4); light.at(x, z, lit); warm.set([near ? lit.warm.r + 0.02 : 0, lit.warm.g, lit.warm.b, turn], i * 4); });
    const drawn = new T.InstancedBufferAttribute(stand.slice(), 4), worn = new T.InstancedBufferAttribute(warm.slice(), 4); let had = '';
    shape.setAttribute('stand', drawn); shape.setAttribute('warm', worn); shape.instanceCount = some.length;
    // Only the trees in view, the nearest first, so that what they hide is never painted. The ball reaches as far below the ground as above it, for the reflections.
    const reach = Math.max(...kind.cards.map(card => Math.hypot(card[0], card[2]))) + 1.2, high = Math.max(...kind.cards.map(card => card[1])) + 1.2;
    stands.push(eye => {
      const order = some.map((_, i) => i).filter(i => { const [x, y, z, size] = some[i]; ball.center.set(x, 0, z); ball.radius = Math.hypot(reach * size, Math.max(high * size + y, 3)); return view.intersectsSphere(ball); });
      const away = (i: number) => Math.hypot(some[i][0] - eye.x, some[i][2] - eye.z); order.sort((a, b) => away(a) - away(b));
      const key = order.join(); if (key === had) return;
      had = key; shape.instanceCount = order.length; order.forEach((from, to) => { drawn.array.set(stand.subarray(from * 4, from * 4 + 4), to * 4); worn.array.set(warm.subarray(from * 4, from * 4 + 4), to * 4); }); drawn.needsUpdate = worn.needsUpdate = true;
    });
    const mesh = new T.Mesh(shape, material); mesh.frustumCulled = false; mesh.renderOrder = order; layers.forEach((layer, i) => i ? mesh.layers.enable(layer) : mesh.layers.set(layer)); scene.add(mesh);
  };
  kinds.forEach((kind, k) => {
    const mine = wood.filter((_, i) => i % kinds.length === k), near = mine.filter(tree => tree[5]), away = mine.filter(tree => !tree[5] && tree[1] > 0), bushes = mine.filter(tree => tree[1] <= 0);
    plant(kind, near, fine ? 1 : 0.55, fine ? 2 : 1, true, [0]); plant(kind, bushes, fine ? 0.4 : 0.25, 0, false, [0], 2); plant(kind, away, fine ? 0.6 : 0.35, 1, false, [0], 3); plant(kind, near, 0.14, 1, true, [MIRROR]);
    const lights = new T.InstancedBufferGeometry(); lights.setAttribute('position', new T.Float32BufferAttribute([...kind.bulbs.slice(0, fine ? 200 : 90), ...festive ? wound(kind, fine ? 0.14 : 0.24) : []].flat(), 3)); lights.instanceCount = near.length;
    lights.setAttribute('stand', new T.InstancedBufferAttribute(new Float32Array(near.flatMap(([x, y, z, s]) => [x, y, z, s])), 4)); lights.setAttribute('turn', new T.InstancedBufferAttribute(new Float32Array(near.map(tree => tree[4])), 1));
    const points = new T.Points(lights, bulb); points.frustumCulled = false; points.renderOrder = 7; scene.add(points);
  });
  return {
    pixels: (high: number) => { bulb.uniforms.size.value = high; },
    see(camera: T.PerspectiveCamera, eye: T.Vector3) { view.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const stand of stands) stand(eye); },
  };
}
