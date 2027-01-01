import { seasonal } from './season';

/** What a street performer wears, as the last free number in their row. 0 is everybody else. */
export const WEARS = { statue: 1, mime: 2, magician: 3, crier: 4, juggler: 5, teller: 6, seller: 7, neon: 8, revue: 9 };

/**
 * Costumes are paint: the bodies are those of the crowd. A statue is bronze from
 * head to toe, a mime has a white face and a striped shirt, and a magician a tail
 * coat with a white shirt front. The town crier's coat is red with gold down the front, and the juggler is all diamonds. The fortune teller's dress is full of stars. Whoever sells has an apron on. Each crew of dancers has an outfit of its own. Knows `c`, `seen`, `known`, `below`, `body` and `skin`.
 */
export const costume = {
  dot: (few: boolean) => `vec3 glow = vec3(0.); if (vPart > .5) {
          vec4 stand_ = cell(0); vec2 from_ = (vAt.xz - stand_.xy) / stand_.w; vec2 own = vec2(cos(stand_.z) * from_.x - sin(stand_.z) * from_.y, sin(stand_.z) * from_.x + cos(stand_.z) * from_.y);
          float grey = dot(seen.rgb, vec3(.3, .6, .1)); bool bare = body && known > .5, hand = body && abs(vRest.x) > (vPart < 2.5 ? .485 : .55); float along = abs(vRest.x) > .19 ? abs(vRest.x) * 1.35 : vRest.y;
          if (vPart > 7.5) {
            // Two crews who dance: one in black with lines of light on it, one in white shirts, waistcoats and a red sash.
            if (body && skin < .5 || bare) {
              float up = vRest.y, side = abs(vRest.x), shade = .55 + 1.1 * clamp(grey, 0., .5); bool arm = side > .2 && up > 1.; skin = 0.;
              if (vPart < 8.5) {
                float line = 0.; if (hand) line = 0.; else if (up < .11) line = step(up, .03); else if (arm) line = max(smoothstep(.012, .006, abs(side - .3)), smoothstep(.012, .006, abs(side - .45)));
                else if (up > 1.) line = max(smoothstep(.014, .007, abs(up - 1.2 - side * .9)), max(smoothstep(.014, .007, abs(up - 1.12 - side * .9)), smoothstep(.012, .006, abs(up - 1.)))); else line = max(smoothstep(.18, .186, side), max(smoothstep(.014, .007, abs(up - .5)), smoothstep(.014, .007, abs(up - .3))));
                // The colour runs up them, and the light jumps on every beat.
                glow = line * (.5 + .5 * cos(time * 1.1 + vec3(0., 2.1, 4.2) - up * 2.4)) * (.75 + .9 * exp(-5. * fract(time * 2.))); c = vec3(.016, .016, .022) * shade;
              }
              else if (up < .11) c = vec3(.015) * shade; else if (hand) c = vec3(.8) * shade; else if (below > .5) c = mix(vec3(.018, .016, .022), vec3(.5, .012, .03), smoothstep(.18, .185, side) * step(up, .9)) * shade;
              else if (arm || side > .165 && up > 1.1) c = mix(vec3(.8, .78, .75), vec3(.5, .012, .03), arm ? step(.335, side) * step(side, .36) : 0.) * shade;
              else { float neck = step(1.24 + side * 2.6, up); c = up < 1.02 ? vec3(.5, .012, .03) * shade : mix(mix(vec3(.02, .017, .026), vec3(.7, .42, .08), step(1.215 + side * 2.6, up)), vec3(.8, .78, .75), neck) * shade; }
            }
          } else if (vPart < 1.5) {
            // Dark in the folds, worn bright where hands and weather get at it, and a little green where rain runs.
            float worn_ = smoothstep(.02, .5, grey), run = .5 + .5 * sin(vAt.x * 31. + sin(vAt.y * 9.) * 2.) * sin(vAt.z * 37. + vAt.y * 3.);
            c = mix(vec3(.13, .07, .028), vec3(.62, .37, .14), worn_); c = mix(c, vec3(.16, .3, .22), .34 * run * smoothstep(.6, .1, worn_)); skin = 0.;
          } else if (vPart < 2.5) {
            // Her face is painted. The shirt has long sleeves and she wears gloves.
            if (skin > .5) { c = mix(vec3(.9, .88, .87) * (.12 + .95 * smoothstep(.01, .24, seen.g)), seen.rgb, .12); skin = .25; }
            else if (hand) { c = vec3(.8) * (.6 + .7 * grey); skin = 0.; }
            else if (body && below < .5) { c = mix(vec3(.018), vec3(.8, .78, .74), step(.5, fract(along * 11.5))) * (.7 + .8 * grey); skin = 0.; }
            else if (body) c = vec3(.02, .02, .024) * (.6 + 1.6 * grey);
          } else if (vPart > 6.5) {
            if (hand) { c = vec3(.7, .67, .6) * (.6 + .8 * grey); skin = 0.; }
            else if (body) {
              float bib = smoothstep(1.16, 1.2, vHigh), apron = step(.0, own.y) * step(abs(own.x), mix(.24, .115, bib)) * step(.5, vHigh) * step(vHigh, 1.38) * step(abs(vRest.x), .24);
              c = mix(bare ? vec3(.16, .03, .04) * (.6 + 1.2 * grey) : c, mix(vec3(.72, .68, .58), vec3(.45, .05, .07), step(.78, fract(own.x * 17. + .1))) * (.8 + .25 * grey), apron); if (apron > .5 || bare) skin = 0.;
            }
          } else if (vPart > 5.5) {
            // A dress the colour of the night, with gold stars, and dark gloves.
            if (hand) { c = vec3(.09, .012, .16) * (.6 + grey); skin = 0.; }
            else if (body && !hand && (!bare || abs(vRest.x) > .2)) {
              float fold = .55 + .9 * clamp(grey * 2.5, 0., .7); vec2 on_ = vec2(atan(own.x, abs(own.y) + .05) * 3.4, vHigh * 9.), in_ = fract(on_) - .5, which_ = floor(on_); float tell = fract(sin(dot(which_, vec2(12.9, 78.2))) * 43758.5), a_ = atan(in_.x, in_.y), star = step(length(in_), .26 * (.55 + .45 * cos(a_ * 5.))) * step(.45, tell);
              c = mix(vec3(.11, .018, .2) * fold, vec3(.85, .55, .14), max(star, step(.965, fract(vHigh * 2.35)))); skin = 0.;
            }
          } else if (vPart > 4.5) {
            // Diamonds in four colours above, and wide stripes below.
            if (hand) { c = vec3(.78) * (.6 + .8 * grey); skin = 0.; }
            else if (body) {
              float fold = .6 + .8 * clamp(grey * 2.2, 0., .6), arm_ = step(.24, abs(vRest.x)); vec2 on_ = vec2(arm_ > .5 ? vRest.y * 1.4 : atan(own.x, abs(own.y) + .05) * .5, (arm_ > .5 ? abs(vRest.x) : vHigh) * 1.) * vec2(7., 6.);
              vec2 cell_ = floor(vec2(on_.x + on_.y, on_.x - on_.y)); float pick_ = mod(cell_.x + cell_.y * 2., 4.); vec2 in_ = abs(fract(vec2(on_.x + on_.y, on_.x - on_.y)) - .5);
              vec3 hue = pick_ < 1. ? vec3(.62, .02, .05) : pick_ < 2. ? vec3(.82, .46, .03) : pick_ < 3. ? vec3(.02, .3, .42) : vec3(.3, .04, .42);
              c = vHigh > .93 || arm_ > .5 ? mix(hue, vec3(.8, .6, .2), step(.47, max(in_.x, in_.y))) * fold : vHigh > .09 ? mix(vec3(.05, .03, .12), vec3(.72, .69, .62), step(.5, fract(own.x * 13.))) * fold : vec3(.5, .02, .04); skin = 0.;
            }
          } else if (vPart > 3.5) {
            // Coat, breeches, white stockings and black shoes.
            if (hand) { c = vec3(.74) * (.6 + .8 * grey); skin = 0.; }
            else if (body || vHigh < 1.) {
              float fold = .7 + .6 * clamp(grey * 2., 0., 1.), ahead = step(.02, own.y), middle = abs(own.x), cuff = step(.43, abs(vRest.x)), chest = step(1.0, vHigh);
              float front = ahead * chest * step(middle, .052), braid = ahead * chest * step(.052, middle) * step(middle, .074), row = ahead * chest * step(.074, middle) * step(middle, .13) * step(.62, fract(vHigh * 11.));
              vec3 coat = vec3(.36, .012, .02), gold = vec3(.66, .4, .09);
              c = vHigh > .86 || abs(vRest.x) > .24 ? mix(mix(coat, gold, max(max(braid, row), cuff * step(.5, abs(vRest.x) < .46 ? 1. : 0.))), vec3(.78), front) * fold : vHigh > .47 ? vec3(.02, .018, .025) * (.6 + 1.3 * grey) : vHigh > .1 ? vec3(.7, .69, .66) * (.75 + .3 * grey) : vec3(.012); skin = 0.;
            }
          } else if (hand) { c = vec3(.72) * (.6 + .8 * grey); skin = 0.; }
          else if (body && !bare) {
            // The shirt front is narrow at the waist. A red bow tie goes on top, as a thing of its own.
            float front = step(.02, own.y) * step(abs(own.x), mix(.035, .1, smoothstep(1.05, 1.42, vHigh))) * step(1.05, vHigh);
            float lapel = step(.02, own.y) * step(abs(own.x), mix(.07, .15, smoothstep(1.05, 1.42, vHigh))) * step(1.05, vHigh);
            c = (below < .5 ? mix(mix(vec3(.014, .012, .02), vec3(.055, .012, .05), lapel) * (.6 + 1.3 * grey), vec3(.8) * (.88 + .12 * step(.12, abs(fract(vHigh * 9.) - .5) + abs(own.x) * 9.)), front) : vec3(.014, .013, .018) * (.6 + 1.3 * grey)); skin = 0.;
          }${few ? '' : seasonal(' coated = 0.;')}
        }`,
  shine: `sum += glow;
        if (vPart > .5 && vPart < 1.5) {
          vec3 r_ = reflect(-v, n); sum = sum * .8 + c * (vWarm * 5. * pow(max(dot(r_, vFrom), 0.), 9.) + vHolo * 3. * pow(max(dot(r_, vBeside), 0.), 7.) + vec3(.5, .42, .55) * smoothstep(-.2, .9, r_.y) + vec3(1.1, .55, .2) * smoothstep(.35, 0., abs(r_.y - .05))) * vOpen;
        }`,
};
