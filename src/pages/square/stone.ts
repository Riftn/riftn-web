import * as T from 'three';
import { FROM, haze, thin, type Lights } from './light';
import { played } from './lightshow';
import { seasonal, WHITE } from './season';
import { wave } from './voice';

/**
 * Everything made of stone, metal, wood or glass: the town hall, the kerbs, the
 * lamp posts, the benches and the corners. Its light was worked out ahead of
 * time and comes with every point, so a pixel only has to look up its stone.
 */
export const LAYERS = ['cobble', 'granite', 'ashlar', 'smooth', 'slate', 'grass', 'bark'] as const;
export const shine = `
  float grain(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float cloudy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y); }`;

export type Stones = { stones: { value: T.Texture }; leans: { value: T.Texture }; time: { value: number }; clock: { value: T.Vector2 } };

/** kind: the great static shape, small things that stand in many places, or a corner that takes its light from the ground. */
export function stone(kind: 'hall' | 'prop' | 'corner', shared: Stones, light: Lights, more: Record<string, T.IUniform> = {}) {
  const many = light.places.length;
  return new T.ShaderMaterial({
    uniforms: { ...shared, places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches }, flash: light.flash, ...more },
    side: kind === 'prop' ? T.DoubleSide : T.FrontSide,
    vertexShader: `
      uniform vec3 flash; uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}];
      attribute float mat; attribute vec2 face; attribute vec4 lit; ${kind === 'prop' ? 'attribute vec4 stand; attribute vec3 warm;' : ''} ${kind === 'corner' ? wave : ''}
      varying vec3 vAt, vN, vLight; varying vec2 vUv; flat varying int vMat;
      void main() {
        vec3 light = lit.rgb * lit.a * lit.a * 8., n = normal;
        ${kind === 'hall' ? 'vec3 at = position * 65.534 + vec3(0., 0., -15.); if (at.y < .01 && normal.y > .9) at.y -= .1; // the lowest flat piece lies on the ground itself, and the two would flicker' : ''}
        ${kind === 'prop' ? 'float c = cos(stand.w), s = sin(stand.w); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec3 at = turn * position * 65.534 + stand.xyz; n = turn * normal; light *= warm;' : ''}
        ${kind === 'corner' ? 'vec3 at = (modelMatrix * vec4(position, 1.)).xyz; n = normalize(mat3(modelMatrix) * normal);' : ''}
        ${kind === 'corner' ? '// From across the square a strip of light would be thinner than a dot and break up, so its lower edge comes down a little.\n        if (mat > 20.5) at.y -= clamp(distance(cameraPosition, at) * .0017 - .03, 0., .07);' : ''}
        ${kind === 'corner' ? '// What a lip or an edge all but hides would sparkle where a sliver of it still shows.\n        if (mat > 19.5) light *= abs(n.y) < .1 ? smoothstep(.62, .36, (cameraPosition.y - at.y) / max(distance(cameraPosition.xz, at.xz), .01)) : smoothstep(.02, .22, dot(n, normalize(cameraPosition - at)));' : ''}
        ${kind === 'corner' ? '// The strips under the steps light up with a voice, from the top one down.\n        if (mat > 19.5) { float run = distance(at.xz, speaker.xy) / speaker.z; if (run < 3.2) light *= 1. + 1.6 * wave(run).x; }' : ''}
        // The holograms and the fireworks are the only light that comes and goes.
        if (mat < 19.5) light += flash * (.2 + max(dot(n, ${kind === 'hall' ? 'vec3(0., .8, .6)' : FROM}), 0.));
        for (int i = 0; i < ${many}; i++) if (places[i].w > .01) {
          vec3 to = places[i].xyz - at; float away = length(to); light += tints[i] * places[i].w * 1.9 / (1. + pow(away / reaches[i], 2.) * 3.) * max(0., 1. - away / (reaches[i] * 4.5)) * (.25 + .75 * max(dot(n, to / away), 0.)) ${kind === 'hall' ? '' : '* .8'};
        }
        vAt = at; vN = n; vUv = face * ${kind === 'corner' ? '1.' : '127.996'}; vLight = light; vMat = int(mat + .5); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      precision highp sampler2DArray; uniform sampler2DArray stones, leans; uniform float time; uniform vec2 clock;
      varying vec3 vAt, vN, vLight; varying vec2 vUv; flat varying int vMat; ${haze} ${shine}
      ${kind === 'corner' ? 'uniform sampler2D fallen; uniform vec4 field;' : ''} ${kind === 'hall' ? played : ''}
      float hand(vec2 p, float turn, float reach, float wide) { vec2 d = vec2(sin(turn), cos(turn)); float along = dot(p, d); return step(-.12, along) * step(along, reach) * smoothstep(wide, wide * .5, abs(dot(p, vec2(d.y, -d.x)))); }
      /** The evening sky in the glass, more of it the flatter the look. */
      vec3 edgeOf(vec3 n, vec3 v) { return vec3(.5, .22, .3) * pow(max(1. - max(dot(n, v), 0.), 0.), 4.) * .8; }
      /** Where a look through an opening ends in the box of a room behind it, and on what: 0 a side, 1 floor or ceiling, 2 the back. */
      float inside(vec3 from, vec3 d, vec3 size, out vec3 hit) {
        vec3 t = vec3((sign(d.x) * size.x - from.x) / d.x, ((d.y > 0. ? size.y : 0.) - from.y) / d.y, size.z / max(d.z, .001)); float first = min(t.x, min(t.y, t.z));
        hit = from + d * first; return first == t.x ? 0. : first == t.y ? 1. : 2.;
      }
      /** The open doors: down a long hall with columns, up the great stairs, to a tall window with the evening in it. */
      vec3 entrance(vec2 p, vec3 d) {
        vec3 from = vec3((p.x - .5) * 2.5, p.y * 3.1, 0.), hit; float wall = inside(from, d, vec3(3.3, 6.4, 14.), hit), best = distance(from, hit), side, k; vec3 c;
        if (wall > 1.5) {
          vec2 q = vec2(abs(hit.x), hit.y - 3.4); float arch = q.y < 1.4 ? q.x - 1.25 : length(vec2(q.x, q.y - 1.4)) - 1.25; float bars = min(abs(fract(q.x / .84 + .5) - .5) * .84, abs(fract(q.y / .8) - .5) * .8);
          c = q.y > 0. && arch < 0. ? mix(vec3(.95, .3, .34), vec3(.12, .13, .42), smoothstep(0., 2.3, q.y)) * 1.15 * smoothstep(.02, .05, bars) : arch < .2 && q.y > -.2 ? vec3(.8, .56, .3) : vec3(.46, .3, .18) * (.7 + .3 * step(.5, fract(hit.x * .45 + .25)));
        } else if (wall > .5) { vec2 q = floor(hit.xz * 1.15); c = hit.y > 1. ? vec3(.62, .46, .3) * (.6 + .4 * step(.14, fract(hit.z * .4))) : abs(hit.x) < .68 ? (abs(hit.x) > .6 ? vec3(.7, .45, .16) : vec3(.2, .015, .02)) : mix(vec3(.1, .07, .06), vec3(.7, .6, .48), mod(q.x + q.y, 2.)); }
        else c = vec3(.6, .42, .26) * mix(.55, 1., smoothstep(.0, .5, abs(fract(hit.z * .4) - .5))) * (abs(hit.y - 4.9) < .12 ? .5 : 1.) * (hit.y < 1. ? .5 : 1.);
        // The stairs are one slope, and every step on it has a dark front and a bright lip.
        k = (from.y + 3.9) / max(d.z * .6 - d.y, .001); vec3 at = from + d * k; side = abs(at.x);
        if (k < best && at.z > 6.5 && at.z < 11.7 && side < 2.3) {
          best = k; hit = at; float f = fract((at.z - 6.5) * 2.7), lip = smoothstep(.72, .86, f);
          c = side > 2.08 ? vec3(.2, .1, .05) : mix(side < .6 ? vec3(.24, .015, .02) : side < .68 ? vec3(.75, .48, .16) : vec3(.62, .5, .36), side < .6 ? vec3(.36, .03, .035) : vec3(.8, .65, .46), lip) * mix(.35 + .4 * f, 1.15, lip); if (side < .6 && f < .1) c = vec3(.9, .6, .2);
        }
        // Two rows of columns.
        for (int i = 0; i < 6; i++) {
          vec2 post = vec2(i < 3 ? -2.55 : 2.55, 2.2 + 3.6 * mod(float(i), 3.)), gap = post - from.xz; float a = dot(d.xz, d.xz), along = dot(gap, d.xz) / a, off = (gap.x * d.z - gap.y * d.x) / sqrt(a);
          if (abs(off) < .3 && along > 0. && along < best) { best = along; hit = from + d * along; c = vec3(.95, .78, .56) * (.35 + .65 * sqrt(1. - off * off / .09)) * (hit.y > 4.5 ? .75 : 1.) * (.9 + .1 * sin(off * 90.)); }
        }
        vec3 lit = vec3(0.), glow = vec3(0.);
        for (int i = 0; i < 2; i++) { vec3 lamp = vec3(0., 4.6, 3.4 + float(i) * 5.4), gap = hit - lamp, to = lamp - from; float near = length(to - d * dot(to, d)); lit += 2.6 / (1. + dot(gap, gap) * .2); glow += exp(-near * near * 14.) * 2.2 + exp(-near * near * 1.2) * .16; }
        return c * vec3(1.3, .84, .46) * (.16 + lit) * .55 + vec3(1.6, 1.0, .45) * glow;
      }
      /** Rooms with their lamps on, seen through old glass. d is the look into the wall: along it, up, and in. */
      vec3 pane(vec2 uv, vec3 d, float dots) {
        float room = floor(uv.x), high = floor(uv.y); vec2 p = fract(uv);
        if (room > 79.) {
          vec2 q = (p - .5) * 2.; float r = length(q), a = atan(q.x, q.y), hour = abs(fract(a / 6.2832 * 12. + .5) - .5) / 12. * 6.2832 * r, quarter = step(abs(fract(a / 6.2832 * 4. + .5) - .5), .02);
          float ink = max(smoothstep(.035, .02, hour) * smoothstep(.68, .7, r) * smoothstep(.93, .91, r) * mix(.8, 1., quarter), max(hand(q, clock.x, .5, .055), hand(q, clock.y, .78, .038))); ink = max(ink, smoothstep(.07, .05, r));
          return mix(vec3(1.9, 1.5, .95) * (1.05 - .45 * r * r), vec3(.03, .02, .02), ink);
        }
        if (room > 59.) return entrance(p, d);
        if (room > 38.) return vec3(1.5, .82, .35);
        float some = grain(vec2(room, high)), side = abs(p.x - .5) * 2.; vec3 warm = mix(vec3(1.35, .66, .24), vec3(1.5, .95, .5), some);
        // Curtains to the sides, and between them the room itself: a wall of books or a painting, and a chandelier.
        float cloth = smoothstep(.6, .74, side + .08 * sin(p.y * 5. + some * 6.)) * step(high, 1.5), fine = smoothstep(.05, .012, dots);
        vec3 from = vec3((p.x - .5) * 1.6, .8 + p.y * 2.5, 0.), size = vec3(2.1, 4.2, 4.6), hit; float wall = inside(from, d, size, hit);
        vec3 c = vec3(.8, .62, .42);
        if (wall < .5) c *= mix(.8, 1.15, smoothstep(.02, .06, abs(fract(hit.z * .8) - .5))) * (hit.y < 1.1 ? .6 : 1.);
        else if (wall < 1.5) c = hit.y > 2. ? vec3(1., .85, .66) : vec3(.3, .16, .08);
        else if (some > .45) { vec2 q = vec2(hit.x * 15., hit.y * 2.8); float spine = grain(floor(q)), post = step(.06, abs(fract(hit.x * .72 + .5) - .5)); c = mix(vec3(.2, .11, .06), mix(vec3(.34, .12, .07), mix(vec3(.12, .15, .12), vec3(.46, .33, .17), step(.55, spine)), step(.35, spine)) * step(.14, fract(q.y)) * step(fract(q.y), .72 + .24 * grain(floor(q) + 9.)) * (.55 + .45 * step(.14, fract(q.x))) + vec3(.06, .03, .015), fine * post); }
        else { vec2 q = abs(vec2(hit.x, hit.y - 2.2)) - vec2(.8, .6); float frame = max(q.x, q.y); c = frame > .1 ? c * (hit.y < 1. ? .55 : 1.) : frame > 0. ? vec3(1., .7, .25) : mix(vec3(.2, .28, .3), vec3(.6, .42, .26), smoothstep(1.8, 2.6, hit.y + .3 * sin(hit.x * 3.))); }
        vec3 lamp = vec3(0., 3.1, 2.1), to = lamp - from, gap = hit - lamp; c *= .3 + 2.1 / (1. + dot(gap, gap) * .42);
        float near = length(to - d * dot(to, d)); c += vec3(1.7, 1.15, .55) * (exp(-near * near * 26.) * 1.6 + exp(-near * near * 2.2) * .35);
        // Now and then somebody stands at the window.
        if (some > .74 && high < 1.5) { vec3 at = from + d * (.9 / max(d.z, .2)); vec2 q = vec2(at.x - .25 * sin(time * .11 + some * 40.), at.y); float body = min(length((q - vec2(0., 1.68)) * vec2(1.25, 1.)) - .13, max(length((q - vec2(0., .9)) * vec2(1., .36)) - .27, q.y - 1.5)); c = mix(c * .1, c, smoothstep(-.02, .03, body)); }
        return mix(c * warm * .95, warm * (.3 + .4 * p.y) * (.75 + .25 * sin(p.x * 95.) * fine), cloth) * mix(.7, 1.15, some);
      }
      ${kind === 'prop' ? thin : ''}
      void main() {${kind === 'prop' ? ' if (thin(vAt, 1., 3.2)) discard;' : ''}
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), light = vLight, c; if (!gl_FrontFacing) n = -n; vec2 uv = vUv, lean = vec2(0.), gx = dFdx(uv), gy = dFdy(uv); float open = 1., gloss = .05, metal = 0.;
        ${kind === 'corner' ? 'vec3 round = texture2D(fallen, (vAt.xz - field.xy) / field.zw).rgb; light += round * round * 2. * (.4 + .6 * max(n.y, 0.)) * mix(.55, 1., smoothstep(0., .5, vAt.y));' : ''}
        ${kind === 'hall' ? '// While there is a show on the front, the lamps of the house go down. The kerb round the square is of the same stone, but no part of that.\n        float near_ = smoothstep(14., 11.5, vAt.z - front), house = 1. - .84 * show.z * near_; vec3 thrown = vec3(0.); light *= house; if (show.y > .002 && near_ > 0.) thrown = near_ * playing(vAt, n, distance(cameraPosition, vAt) * .0011, vMat == 1 || vMat == 8 ? 1. : 0.);' : ''}
        float stain = cloudy(vAt.xy * .55 + vAt.z * .3) * .6 + cloudy(vAt.xy * 2.3 + vAt.zz) * .4;
        if (vMat == 6) { vec3 along = normalize(vec3(n.z, 0., -n.x) + 1e-5); gl_FragColor = vec4(hazy(pane(uv, vec3(-dot(v, along), -v.y, max(dot(v, n), .02)), abs(gx.x) + abs(gy.x))${kind === 'hall' ? ' * house + thrown * .12' : ''} + edgeOf(n, v), vAt), 1.); }
        else if (vMat == 9) { gl_FragColor = vec4(vec3(5.2, 3.3, 1.55)${kind === 'hall' ? ' * house' : ''}, 1.); }
        else if (vMat == 11) { gl_FragColor = vec4(vec3(1.9, 1.15, .52)${kind === 'hall' ? ' * house' : ''}, 1.); }
        else if (vMat > 19) { gl_FragColor = vec4(vLight, 1.); }
        else {
          int layer = vMat == 0 ? 2 : vMat == 2 ? 1 : vMat == 3 ? 4 : 3; float size = vMat == 0 ? 4.6 : vMat == 2 ? 3.2 : vMat == 3 ? 4. : 2.6;
          vec3 seen = textureGrad(stones, vec3(uv / size, layer), gx / size, gy / size).rgb, rough = textureGrad(leans, vec3(uv / size, layer), gx / size, gy / size).rgb; lean = rough.xy * 2. - 1.;
          if (vMat == 0) c = seen * vec3(1.02, .96, .88) * (.78 + .34 * stain);
          else if (vMat == 1) c = vec3(.62, .55, .45) * (seen.g / .235) * (.8 + .3 * stain);
          else if (vMat == 2) { c = vec3(.3, .295, .31) * (.45 + seen.g / .13 * .55) * (.75 + .4 * stain); gloss = .3; }
          else if (vMat == 3) { c = seen * .55; gloss = .2; }
          else if (vMat == 4) { c = mix(vec3(.12, .33, .27), vec3(.2, .24, .16), smoothstep(.45, .8, cloudy(vec2(uv.x * 2.4, uv.y * .5)))) * (.8 + .4 * stain); gloss = .25; }
          else if (vMat == 5) { c = vec3(.022, .024, .028); gloss = .5; metal = .4; }
          else if (vMat == 7) { c = vec3(.17, .085, .04) * (.55 + .8 * cloudy(vec2(uv.x * 1.2, uv.y * 26.))); gloss = .14; }
          else { c = vec3(.4, .25, .09) * (.7 + .5 * stain); gloss = .6; metal = 1.; }
          // The light was caught point by point. Which way the stone leans puts the fine shading back.
          ${seasonal(`// Snow lies on whatever looks up.
          float lie = smoothstep(${kind === 'hall' ? '.3, .56' : '.42, .74'}, n.y + .3 * (stain - .5) + .12 * lean.y)${kind === 'hall' ? ' * (vAt.y < 3. && vAt.z > -45. ? smoothstep(1.4, 4.4, abs(vAt.x) + 2. * cloudy(vAt.xz * .7)) : 1.)' : kind === 'corner' ? ' * (vMat == 5 ? 0. : .8 * smoothstep(.34, .8, .55 * cloudy(vAt.xz * 2.3) + .3 * cloudy(vAt.xz * 7.) + .2 * cloudy(vAt.xz * 23.) + .1 - .22 * smoothstep(.15, .5, vAt.y)))' : ''};
          c = mix(c, ${WHITE} * (.86 + .24 * stain), lie); gloss *= 1. - lie; lean *= 1. - .7 * lie; light += ${kind === 'hall' ? 'mix(vec3(.05, .055, .09), vec3(.2, .17, .24), smoothstep(3., 9., vAt.y))' : 'vec3(.05, .055, .09)'} * lie;`)}
          ${kind === 'hall' ? 'light += thrown;' : ''}
          light *= 1. + dot(lean, vec2(.25, vMat == 2 ? .5 : -.8)) * .9;
          float edge = pow(max(1. - max(dot(n, v), 0.), 0.), 4.); vec3 sum = c * light;
          sum += light * gloss * (.1 + edge * .9) * mix(vec3(.35), c * 2.4, metal) + edge * gloss * vec3(.05, .055, .1);
          gl_FragColor = vec4(hazy(sum, vAt), 1.);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
