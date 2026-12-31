import { seasonal } from './season';

/** What a street performer wears, as the last free number in their row. 0 is everybody else. */
export const WEARS = { statue: 1, mime: 2, magician: 3 };

/**
 * Costumes are paint: the bodies are those of the crowd. A statue is bronze from
 * head to toe, a mime has a white face and a striped shirt, and a magician a tail
 * coat with a white shirt front. Knows `c`, `seen`, `known`, `below`, `body` and `skin`.
 */
export const costume = {
  dot: (few: boolean) => `if (vPart > .5) {
          vec4 stand_ = cell(0); vec2 from_ = (vAt.xz - stand_.xy) / stand_.w; vec2 own = vec2(cos(stand_.z) * from_.x - sin(stand_.z) * from_.y, sin(stand_.z) * from_.x + cos(stand_.z) * from_.y);
          float grey = dot(seen.rgb, vec3(.3, .6, .1)); bool bare = body && known > .5, hand = body && abs(vRest.x) > (vPart < 2.5 ? .485 : .55); float along = abs(vRest.x) > .19 ? abs(vRest.x) * 1.35 : vRest.y;
          if (vPart < 1.5) {
            // Dark in the folds, worn bright where hands and weather get at it, and a little green where rain runs.
            float worn_ = smoothstep(.02, .5, grey), run = .5 + .5 * sin(vAt.x * 31. + sin(vAt.y * 9.) * 2.) * sin(vAt.z * 37. + vAt.y * 3.);
            c = mix(vec3(.13, .07, .028), vec3(.62, .37, .14), worn_); c = mix(c, vec3(.16, .3, .22), .34 * run * smoothstep(.6, .1, worn_)); skin = 0.;
          } else if (vPart < 2.5) {
            // Her face is painted. The shirt has long sleeves and she wears gloves.
            if (skin > .5) { c = mix(vec3(.9, .88, .87) * (.12 + .95 * smoothstep(.01, .24, seen.g)), seen.rgb, .12); skin = .25; }
            else if (hand) { c = vec3(.8) * (.6 + .7 * grey); skin = 0.; }
            else if (body && below < .5) { c = mix(vec3(.018), vec3(.8, .78, .74), step(.5, fract(along * 11.5))) * (.7 + .8 * grey); skin = 0.; }
            else if (body) c = vec3(.02, .02, .024) * (.6 + 1.6 * grey);
          } else if (hand) { c = vec3(.72) * (.6 + .8 * grey); skin = 0.; }
          else if (body && !bare) {
            // The shirt front is narrow at the waist. A red bow tie goes on top, as a thing of its own.
            float front = step(.02, own.y) * step(abs(own.x), mix(.035, .1, smoothstep(1.05, 1.42, vHigh))) * step(1.05, vHigh);
            float lapel = step(.02, own.y) * step(abs(own.x), mix(.07, .15, smoothstep(1.05, 1.42, vHigh))) * step(1.05, vHigh);
            c = (below < .5 ? mix(mix(vec3(.014, .012, .02), vec3(.055, .012, .05), lapel) * (.6 + 1.3 * grey), vec3(.8) * (.88 + .12 * step(.12, abs(fract(vHigh * 9.) - .5) + abs(own.x) * 9.)), front) : vec3(.014, .013, .018) * (.6 + 1.3 * grey)); skin = 0.;
          }${few ? '' : seasonal(' coated = 0.;')}
        }`,
  shine: `if (vPart > .5 && vPart < 1.5) {
          vec3 r_ = reflect(-v, n); sum = sum * .8 + c * (vWarm * 5. * pow(max(dot(r_, vFrom), 0.), 9.) + vHolo * 3. * pow(max(dot(r_, vBeside), 0.), 7.) + vec3(.5, .42, .55) * smoothstep(-.2, .9, r_.y) + vec3(1.1, .55, .2) * smoothstep(.35, 0., abs(r_.y - .05))) * vOpen;
        }`,
};
