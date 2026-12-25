import * as T from 'three';
import { haze, type Lights } from './light';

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
    uniforms: { ...shared, places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches }, ...more },
    side: kind === 'prop' ? T.DoubleSide : T.FrontSide,
    vertexShader: `
      uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}];
      attribute float mat; attribute vec2 face; attribute vec4 lit; ${kind === 'prop' ? 'attribute vec4 stand; attribute vec3 warm;' : ''}
      varying vec3 vAt, vN, vLight; varying vec2 vUv; flat varying int vMat;
      void main() {
        vec3 light = lit.rgb * lit.a * lit.a * 8., n = normal;
        ${kind === 'hall' ? 'vec3 at = position * 65.534 + vec3(0., 0., -15.);' : ''}
        ${kind === 'prop' ? 'float c = cos(stand.w), s = sin(stand.w); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec3 at = turn * position * 65.534 + stand.xyz; n = turn * normal; light *= warm;' : ''}
        ${kind === 'corner' ? 'vec3 at = (modelMatrix * vec4(position, 1.)).xyz; n = normalize(mat3(modelMatrix) * normal);' : ''}
        // The holograms are the only light that comes and goes.
        for (int i = 0; i < ${many}; i++) if (places[i].w > .01) {
          vec3 to = places[i].xyz - at; float away = length(to); light += tints[i] * places[i].w * 1.9 / (1. + pow(away / reaches[i], 2.) * 3.) * max(0., 1. - away / (reaches[i] * 4.5)) * (.25 + .75 * max(dot(n, to / away), 0.)) ${kind === 'hall' ? '' : '* .8'};
        }
        vAt = at; vN = n; vUv = face * ${kind === 'corner' ? '1.' : '127.996'}; vLight = light; vMat = int(mat + .5); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `
      precision highp sampler2DArray; uniform sampler2DArray stones, leans; uniform float time; uniform vec2 clock;
      varying vec3 vAt, vN, vLight; varying vec2 vUv; flat varying int vMat; ${haze} ${shine}
      ${kind === 'corner' ? 'uniform sampler2D fallen; uniform vec4 field;' : ''}
      float hand(vec2 p, float turn, float reach, float wide) { vec2 d = vec2(sin(turn), cos(turn)); float along = dot(p, d); return step(-.12, along) * step(along, reach) * smoothstep(wide, wide * .5, abs(dot(p, vec2(d.y, -d.x)))); }
      /** Rooms with their lamps on, seen through old glass. */
      vec3 pane(vec2 uv) {
        float room = floor(uv.x), high = floor(uv.y); vec2 p = fract(uv);
        if (room > 79.) {
          vec2 q = (p - .5) * 2.; float r = length(q), a = atan(q.x, q.y), hour = abs(fract(a / 6.2832 * 12. + .5) - .5) / 12. * 6.2832 * r, quarter = step(abs(fract(a / 6.2832 * 4. + .5) - .5), .02);
          float ink = max(smoothstep(.035, .02, hour) * smoothstep(.68, .7, r) * smoothstep(.93, .91, r) * mix(.8, 1., quarter), max(hand(q, clock.x, .5, .055), hand(q, clock.y, .78, .038))); ink = max(ink, smoothstep(.07, .05, r));
          return mix(vec3(1.9, 1.5, .95) * (1.05 - .45 * r * r), vec3(.03, .02, .02), ink);
        }
        if (room > 59.) return vec3(2.1, 1.15, .5) * (.55 + .7 * p.y) * (1. - .35 * abs(p.x - .5));
        if (room > 38.) return vec3(1.5, .82, .35);
        float some = grain(vec2(room, high)), side = abs(p.x - .5) * 2.; vec3 warm = mix(vec3(1.35, .66, .24), vec3(1.5, .95, .5), some);
        // Curtains to the sides, a chandelier's light near the top, dimmer towards the floor.
        float cloth = smoothstep(.62, .78, side + .08 * sin(p.y * 5. + some * 6.)), glow = .34 + .75 * exp(-pow((p.y - .72) * 2.6, 2.) - side * side * 1.4);
        return warm * glow * mix(1., .42 + .14 * sin(p.x * 95.), cloth) * mix(.55, 1.15, some);
      }
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), light = vLight, c; if (!gl_FrontFacing) n = -n; vec2 uv = vUv, lean = vec2(0.); float open = 1., gloss = .05, metal = 0.;
        ${kind === 'corner' ? 'vec3 round = texture2D(fallen, (vAt.xz - field.xy) / field.zw).rgb; light += round * round * 2. * (.4 + .6 * max(n.y, 0.)) * mix(.55, 1., smoothstep(0., .5, vAt.y));' : ''}
        float stain = cloudy(vAt.xy * .55 + vAt.z * .3) * .6 + cloudy(vAt.xy * 2.3 + vAt.zz) * .4;
        if (vMat == 6) { gl_FragColor = vec4(hazy(pane(uv), distance(cameraPosition, vAt)), 1.); }
        else if (vMat == 9) { gl_FragColor = vec4(vec3(5.2, 3.3, 1.55), 1.); }
        else if (vMat == 11) { gl_FragColor = vec4(vec3(1.9, 1.15, .52), 1.); }
        else if (vMat > 19) { gl_FragColor = vec4(vLight, 1.); }
        else {
          int layer = vMat == 0 ? 2 : vMat == 2 ? 1 : vMat == 3 ? 4 : 3; float size = vMat == 0 ? 4.6 : vMat == 2 ? 3.2 : vMat == 3 ? 4. : 2.6;
          vec3 seen = texture(stones, vec3(uv / size, layer)).rgb, rough = texture(leans, vec3(uv / size, layer)).rgb; lean = rough.xy * 2. - 1.;
          if (vMat == 0) c = seen * vec3(1.02, .96, .88) * (.78 + .34 * stain);
          else if (vMat == 1) c = vec3(.62, .55, .45) * (seen.g / .235) * (.8 + .3 * stain);
          else if (vMat == 2) { c = vec3(.3, .295, .31) * (.45 + seen.g / .13 * .55) * (.75 + .4 * stain); gloss = .3; }
          else if (vMat == 3) { c = seen * .55; gloss = .2; }
          else if (vMat == 4) { c = mix(vec3(.12, .33, .27), vec3(.2, .24, .16), smoothstep(.45, .8, cloudy(vec2(uv.x * 2.4, uv.y * .5)))) * (.8 + .4 * stain); gloss = .25; }
          else if (vMat == 5) { c = vec3(.022, .024, .028); gloss = .5; metal = .4; }
          else if (vMat == 7) { c = vec3(.17, .085, .04) * (.55 + .8 * cloudy(vec2(uv.x * 1.2, uv.y * 26.))); gloss = .14; }
          else { c = vec3(.4, .25, .09) * (.7 + .5 * stain); gloss = .6; metal = 1.; }
          // The light was caught point by point. Which way the stone leans puts the fine shading back.
          light *= 1. + dot(lean, vec2(.25, vMat == 2 ? .5 : -.8)) * .9;
          float edge = pow(1. - max(dot(n, v), 0.), 4.); vec3 sum = c * light;
          sum += light * gloss * (.1 + edge * .9) * mix(vec3(.35), c * 2.4, metal) + edge * gloss * vec3(.05, .055, .1);
          gl_FragColor = vec4(hazy(sum, distance(cameraPosition, vAt)), 1.);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
