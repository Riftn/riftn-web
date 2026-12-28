import { advance, OPENING, type Way } from './arrival';

/** What the page tells the picture, and what the picture tells the page. */
export type Tell = { size?: [number, number, number]; loaded?: number; art?: ImageBitmap; sky?: ImageBitmap };
export type Heard = 'drawn' | 'opening' | 'open' | 'none';

const shared = `#version 300 es
precision highp float;
uniform vec2 size; uniform float time, loaded, opened, arted, skied; uniform sampler2D art, sky; out vec4 result;
const float TAU = 6.2831853;
float sq(float x) { return x * x; }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float soft(float a, float b, float x) { return smoothstep(a, b, x); }
float ease(float a, float b, float x) { x = clamp((x - a) / (b - a), 0., 1.); return x * x * x * (x * (6. * x - 15.) + 10.); }
/** The words, on the right of the art: 0 while loading, 1 when it is done. */
vec4 words(vec2 at, float which) { if (abs(at.x) > 1. || abs(at.y) > 1.) return vec4(0.); return texture(art, vec2(.75 + at.x * .249, .125 + which * .25 - at.y * .124)) * arted; }
vec3 film(vec3 c) { c = max(c, 0.); c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(c, vec3(1. / 2.2)); }
`;

/** A round vault door in machined metal. Its rings turn while light runs round it, then the whole door flows outwards from the middle. */
const vault = shared + `
float turnA, turnB, turnC, hole;
float step2(float a, float b, float r, float w) { return smoothstep(a - w, a + w, r) * smoothstep(b + w, b - w, r); }
float emblem(vec2 p, float blur) { vec2 uv = vec2(.25 + p.x * 1.02, .5 - p.y * 2.04); if (abs(p.x) > .24 || abs(p.y) > .24) return 0.; vec4 c = texture(art, uv); return mix(c.r, c.g, blur) * arted; }
float blades(vec2 p, float r, float t) { return (t + turnC + 1.15 * log(r + .09)) * 9. / TAU; }
float height(vec2 p) {
  float r = length(p), t = atan(p.y, p.x), h = 0.;
  // The bulkhead the door sits in.
  float wall = smoothstep(1.03, 1.05, r), plate = abs(fract(t * 10. / TAU) - .5) * TAU / 10. * r;
  h -= wall * .05 * smoothstep(.016, .004, abs(plate - .3 * r)); h += wall * .045 * step2(1.17, 1.44, r, .012) + wall * .03 * smoothstep(1.62, 1.64, r);
  float bolt = length(vec2(fract(t * 30. / TAU) - .5, (r - 1.105) * 30. / TAU / 1.105)); h += wall * .04 * smoothstep(.2, .14, bolt);
  h += .11 * step2(.885, 1.02, r, .018);
  // Outer ring, with locks that pull in when it opens.
  float a = (t + turnA) * 12. / TAU, lug = smoothstep(.31, .27, abs(fract(a) - .5)), tuck = .07 * ease(.0, .45, opened);
  h += .035 * step2(.70, .845, r, .01) + .07 * lug * step2(.725, .822 - tuck, r, .007) - .02 * lug * step2(.745, .80 - tuck, r, .006);
  // Inner ring, finely cut, with three grips.
  float b = (t + turnB) * 3. / TAU, grip = smoothstep(.17, .155, abs(fract(b) - .5));
  h += .085 * step2(.545, .69, r, .014) + .010 * (.5 + .5 * cos((t + turnB) * 108.)) * step2(.60, .645, r, .006) * (1. - grip) - .035 * grip * step2(.585, .655, r, .008);
  // The blades, each lying over the next.
  float f = fract(blades(p, r, t)), in1 = smoothstep(.54, .52, r) * smoothstep(.235, .25, r);
  h += in1 * (.055 * f - .035 * smoothstep(.035, .0, f) - .010 * smoothstep(.02, .008, abs(f - .3)));
  // The middle, with the mark standing out of it like poured metal.
  float hub = smoothstep(.245, .232, r); h += hub * (.055 + .02 * sqrt(max(0., 1. - r * r / .06))) - .02 * step2(.214, .222, r, .003);
  h += hub * .085 * smoothstep(.12, .85, emblem(p, 1.));
  return h;
}
vec3 studio(vec3 d) {
  float v = d.y + .12 * sin(time * .37), u = d.x;
  vec3 c = mix(vec3(.012, .017, .03), vec3(.07, .095, .14), smoothstep(-.7, .9, v));
  float sweep = u * .75 + v * .5 - .55 * sin(time * .62);
  c += vec3(.92, .97, 1.08) * 1.7 * smoothstep(.17, .05, abs(sweep)) + vec3(.75, .86, 1.) * .75 * smoothstep(.1, .02, abs(v - .52)) * smoothstep(.95, .4, abs(u));
  c += vec3(.12, .62, .78) * .5 * smoothstep(.22, .0, abs(v + .48 + .1 * u)) + vec3(.44, .32, .95) * .38 * smoothstep(.26, 0., abs(u + .72 - .1 * sin(time * .3)));
  return c;
}
void main() {
  float unit = min(size.x, size.y) * .5; bool phone = size.x < size.y;
  vec2 q = (gl_FragCoord.xy - size * .5) / unit, p = q; float big = phone ? .9 : .79;
  p -= vec2(0., phone ? .16 : .115); p /= big * mix(1., 1.12, ease(.0, 1.7, opened)) * (1. + .006 * sin(time * .9));
  p += .008 * vec2(sin(time * .5), cos(time * .41));
  float raw = length(p), way = atan(p.y, p.x), go = max(0., (opened - .42) / 1.45);
  // The hole keeps the shape of the blades, and everything flows away from it.
  hole = 3.4 * go * go * go + .012 * soft(.25, .42, opened);
  float local = mod(way + go * 2.6, TAU / 9.) - TAU / 18., edge = hole / mix(cos(local) / cos(TAU / 18.), 1., .15), r = raw - edge;
  vec2 s = raw > 1e-4 ? p / raw * max(r, 0.) : p; s = spin(-go * 1.5 * exp(-max(r, 0.) * 1.2)) * s;
  float beat = time * .55, tick = floor(beat) + ease(.0, .72, fract(beat)), rush = ease(.05, 1.1, opened);
  turnA = -tick * TAU / 24. - rush * 1.7; turnB = time * .16 + loaded * 2.4 + rush * 2.6; turnC = .12 * sin(time * .45) + loaded * .7 + rush * 1.2;
  float px = 1.6 / (unit * big), e = max(px, .0022), h = height(s), hx = height(s + vec2(e, 0)), hy = height(s + vec2(0, e));
  float wideE = .022, round4 = (height(s + vec2(wideE, wideE)) + height(s - vec2(wideE, wideE)) + height(s + vec2(-wideE, wideE)) + height(s + vec2(wideE, -wideE))) * .25;
  float shade = clamp(1. - (round4 - h) * 15., .16, 1.25), R = length(s), turn = atan(s.y, s.x);
  vec3 n = normalize(vec3(-(hx - h) / e * .62, -(hy - h) / e * .62, 1.));
  float hub = smoothstep(.245, .235, R), face = hub * smoothstep(.35, .65, emblem(s, 0.));
  // Turned on a lathe: fine rings that stretch every reflection. The mark is smooth, and moves like a liquid.
  float grain = hash(vec2(floor(R * 520.), 3.)) - .5; vec2 round2 = vec2(-s.y, s.x) / max(R, .001), out2 = s / max(R, .001);
  n.xy += (1. - hub) * out2 * grain * .055; vec2 flow = vec2(noise(s * 9. + time * .5), noise(s * 9. - time * .45 + 9.)) - .5; n.xy += face * flow * .55; n = normalize(n);
  vec3 eye = normalize(vec3(p, -2.4)), bounce = reflect(eye, n), light = normalize(vec3(cos(time * .55) * 1.3, 1.1 + .3 * sin(time * .4), 1.3) - vec3(p, 0.) * .7);
  float ringA = step2(.70, .845, R, .004), ringB = step2(.545, .69, R, .004), collar = step2(.885, 1.02, R, .006), blade = smoothstep(.54, .53, R) * (1. - hub);
  vec3 metal = vec3(.30, .335, .40); metal *= mix(1., .30, smoothstep(1.02, 1.05, R)); metal = mix(metal, vec3(.30, .33, .40), ringA); metal = mix(metal, vec3(.60, .64, .72), ringB); metal = mix(metal, vec3(.44, .47, .54), collar); metal = mix(metal, vec3(.25, .29, .38), blade); metal = mix(metal, vec3(.10, .12, .17), hub); metal = mix(metal, vec3(1.25, 1.28, 1.34), face);
  float diffuse = max(0., dot(n, light)), halfway = max(0., dot(n, normalize(light - eye)));
  vec3 c = metal * (studio(bounce) * 1.05 + .055 + .16 * diffuse) + metal * pow(halfway, 46.) * .8 + metal * pow(halfway, 9.) * .1;
  c *= shade;
  // Light runs round the door as things load, with a bright head, and leaks into the seams.
  float along = fract(.25 - way / TAU), lit = opened > 0. ? 1. : smoothstep(loaded + .004, loaded - .012, along), gap = abs(R - .866), head = exp(-sq(min(abs(along - loaded), 1. - abs(along - loaded)) * 26.)) * step(.001, loaded) * (opened > 0. ? 0. : 1.);
  float pulse = .82 + .18 * sin(along * TAU * 3. - time * 5.), surge = 1. + 2.4 * exp(-opened * 3.) * step(.0001, opened);
  vec3 glow = mix(vec3(.80, .92, 1.15), vec3(1.05, 1.1, 1.2), head);
  c = mix(c, vec3(.004, .006, .012), step2(.849, .883, R, .003) * .96);
  c += glow * (lit * pulse * surge + head * 2.) * (3.4 * smoothstep(.0125, .0075, gap) + .16 / (1. + sq(gap * 24.)) + .30 * metal / (1. + sq(gap * 7.)) * (.4 + 2. * max(0., -dot(n.xy, out2) * sign(R - .866))));
  float f = fract(blades(s, R, turn)), seam = min(f, 1. - f) * TAU / 9. * R, wake = smoothstep(.55 - .34 * loaded, .56, R) * loaded + opened;
  c += blade * glow * (smoothstep(.006, .001, seam) * .9 + .035 / (1. + sq(seam * 60.))) * min(wake, 1.6) * (.65 + .35 * sin(R * 30. + time * 4.));
  c += face * vec3(.75, .88, 1.1) * (.10 + .9 * soft(.0, .3, opened)) + hub * (1. - face) * vec3(.35, .55, .8) * emblem(s, 1.) * (.12 + .7 * soft(0., .3, opened));
  c += vec3(.09, .14, .2) * .3 * cloud(q * 1.3 + vec2(time * .07, -time * .04)) * smoothstep(.3, 1.6, length(q));
  c *= 1. - .5 * smoothstep(.95, 2.3, length(q / vec2(phone ? 1. : 1.25, phone ? 1.5 : 1.)));
  c *= 1. - .72 * smoothstep(.42, .1, length((q - vec2(0., phone ? -1.03 : -.87)) / vec2(phone ? 1.9 : 1.5, 1.))) * (1. - soft(.7, 1.1, opened));
  float lip = exp(-max(r, 0.) * 13.) * soft(.25, .5, opened) * (1. - soft(1.2, 1.8, opened)); c += vec3(.95, 1.02, 1.15) * lip * 2.6;
  c *= ease(0., .55, time);
  float shut = hole > .001 ? smoothstep(-px, px, r) : 1., inside = (1. - shut) * exp(r * 5.) * (1. - soft(.9, 1.6, opened)) * .85;
  vec3 shown = film(c) * shut + vec3(.86, .93, 1.) * inside; float solid = max(shut, inside);
  vec4 label = words((q - vec2(0., phone ? -1.02 : -.855)) / vec2(phone ? .78 : .5, phone ? .195 : .125), step(.0001, opened)) * soft(.25, .8, time) * (1. - soft(.55, .85, opened));
  result = label + vec4(shown + (hash(gl_FragCoord.xy + time) - .5) * .012 * shut, solid) * (1. - label.a);
}`;

/** Your own pass, scanned in a dark hall above the city. The city comes into focus as things load. */
const pass = shared + `
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
/** Out-of-focus lights open into soft discs. */
vec3 city(vec2 uv, float blur) {
  vec3 sum = vec3(0.); float all = 0.;
  for (int i = 0; i < 22; i++) { float k = float(i) + .5, a = k * 2.39996, r = sqrt(k / 22.); vec3 c = textureLod(sky, uv + vec2(cos(a) * .5, sin(a)) * r * blur, log2(1. + blur * 820.)).rgb; c = pow(c, vec3(2.2)); float w = .12 + 7. * dot(c, vec3(.4, .5, .1)); sum += c * w; all += w; }
  return sum / all * skied;
}
/** The ribs of the hall on both sides. */
float rib(vec2 p, float grow) { p.x = abs(p.x); vec2 a = vec2(1.28, -.62) * grow, b = vec2(1.47, -.18) * grow, c = vec2(1.42, .42) * grow, d = vec2(1.08, .92) * grow, e = vec2(.4, 1.2) * grow; return min(min(seg(p, a, b), seg(p, b, c)), min(seg(p, c, d), seg(p, d, e))); }
float scan, ok;
vec3 tone() { return mix(vec3(.62, .85, 1.1), vec3(.28, 1.1, .62), ok); }
vec3 hall(vec2 p, float focus, float extra) {
  float wide = size.x / size.y;
  vec2 uv = vec2(.5 + (p.x * .19 + sin(time * .11) * .02) * (wide < 1. ? .8 : 1.), .55 - p.y * .27 - .02);
  float blur = mix(.034, .006, focus) + extra;
  vec3 c = city(uv, blur) * vec3(.86, .95, 1.1) * 1.12; c += vec3(.012, .03, .05);
  // Slow curtains of light high over the towers.
  float curtain = cloud(vec2(p.x * 1.4 + time * .05, p.y * .35 - time * .03)), high = smoothstep(.0, .9, p.y);
  c += high * (mix(vec3(.05, .42, .5), vec3(.32, .16, .7), smoothstep(-.9, .9, p.x + .4 * sin(time * .2))) * pow(curtain, 2.6) * .75);
  float near = 0.;
  for (int i = 0; i < 2; i++) {
    float grow = i == 0 ? 1.0 : 1.36, d = rib(p * (wide < 1. ? 1.6 : 1.) + vec2(sin(time * .17) * .012 * float(i + 1), 0.), grow), w = i == 0 ? .052 : .085, soften = i == 0 ? .007 : .03;
    c = mix(c, vec3(.012, .017, .028) + vec3(.05, .07, .1) * smoothstep(w, 0., d) + vec3(.10, .14, .2) * smoothstep(w * .5, w, d) * .5, smoothstep(w + soften, w - soften, d));
    float line = abs(d - w * .82); c += tone() * (smoothstep(.006 + soften * .5, .0, line) * .85 + .02 / (1. + sq(line * 18.))) * (.55 + .45 * focus) * (i == 0 ? 1. : .5);
  }
  return c;
}
void main() {
  float unit = min(size.x, size.y) * .5, wide = size.x / size.y; bool phone = wide < 1.;
  vec2 q = (gl_FragCoord.xy - size * .5) / unit; ok = soft(0., .22, opened);
  float leave = ease(.6, 1.55, opened), focus = ease(0., 1., loaded), dive = 1. - .42 * ease(.55, 1.8, opened); vec2 p = q * dive;
  float floorAt = phone ? -1.12 : -.66; vec3 c;
  if (p.y > floorAt) c = hall(p, focus, 0.);
  else {
    // A polished floor: the same hall upside down, softer the further it is from the wall.
    float depth = floorAt - p.y; vec2 m = vec2(p.x + (noise(vec2(p.x * 26., p.y * 90.)) - .5) * .012, floorAt + depth * 1.25);
    c = hall(m, focus, .012 + depth * .05) * mix(.5, .13, smoothstep(0., .75, depth)) + vec3(.004, .007, .013);
    float lane = abs(abs(p.x) / (.34 + depth * 1.05) - 1.); c += tone() * smoothstep(.012, .002, lane) * .55 * smoothstep(.0, .1, depth);
  }
  c += tone() * .10 / (1. + sq((p.y - floorAt) * 60.)) + vec3(.03, .05, .075) * exp(-abs(p.y - floorAt) * 5.) * (.5 + cloud(vec2(p.x * 1.6 - time * .09, p.y * 3.)));

  // The pass hangs on a strap, swings in, settles, and turns a little so the foil plays in the light.
  float cardH = phone ? .80 : .585; vec2 card = vec2(cardH * .7, cardH), mid = vec2(0., phone ? .14 : .135);
  float arrive = 1. - pow(1. - clamp(time / 1.0, 0., 1.), 4.), swing = sin(time * 3.1) * .55 * exp(-time * .9);
  float yaw = .30 * sin(time * .75) + swing - leave * 2.6, pitch = .07 * sin(time * .53) + leave * .5, roll = sin(time * 2.3) * .10 * exp(-time * .7);
  vec2 at = q - mid - vec2(0., (1. - arrive) * 2.4 + leave * leave * 2.9 + .008 * sin(time * 1.1)); at = spin(-roll) * at / (1. + leave * .5);
  vec3 X = vec3(cos(yaw), 0., sin(yaw)), Y = vec3(-sin(yaw) * sin(pitch), cos(pitch), cos(yaw) * sin(pitch));
  vec2 A = X.xy - at * X.z / 3., B = Y.xy - at * Y.z / 3.; float det = A.x * B.y - A.y * B.x; vec2 uv = vec2(at.x * B.y - at.y * B.x, A.x * at.y - A.y * at.x) / det;
  float d = box(uv, card, cardH * .075), px = 1.5 / unit;
  scan = cardH * .93 * sin(max(0., time - .9) * 2.1 - 1.57); float scanning = soft(.8, 1.1, time) * (1. - soft(0., .12, opened));

  // Rings of fine marks turn behind it, and fill up with what has loaded.
  float R = length((q - mid) / (phone ? 1.02 : 1.)), T = atan(q.y - mid.y, q.x - mid.x), show = soft(.3, 1.2, time) * (1. - leave);
  float around = fract(.25 - T / TAU), rA = cardH * 1.36, rB = cardH * 1.47;
  float ticks = smoothstep(.42, .3, abs(fract((T + time * .07) * 60. / TAU) - .5)) * smoothstep(.014, .010, abs(R - rB)), arc = smoothstep(.0055, .002, abs(R - rA));
  if (!phone) c += tone() * show * (ticks * .3 + arc * (.12 + 1.1 * step(around, loaded)) + step(around, loaded) * .02 / (1. + sq((R - rA) * 40.)));
  // Shadow and glow of the pass on what is behind it.
  c *= 1. - .55 * smoothstep(.34, -.05, box(at + vec2(-.03, .07), card, .1)) * (1. - leave);
  // The scanner's sheet of light reaches past the pass on both sides, thick with drifting haze.
  float sheet = q.y - mid.y - scan - at.x * .0, reach = exp(-max(0., abs(q.x) - card.x) * 2.6);
  c += tone() * scanning * reach * (.9 * exp(-abs(sheet) * 210.) + .17 * exp(-abs(sheet) * 16.) * (.35 + cloud(vec2(q.x * 5. - time * .6, q.y * 9.))));

  // The strap and its clip.
  vec2 strap = at - vec2(0., card.y * cos(pitch)); float run = strap.y, half2 = .034 + max(0., run) * .10;
  float cloth = min(smoothstep(px, -px, abs(strap.x - half2 * .72) - .021), step(.05, run)) + min(smoothstep(px, -px, abs(strap.x + half2 * .72) - .021), step(.05, run));
  c = mix(c, vec3(.50, .56, .68) * (.55 + .45 * sin(run * 260. + strap.x * 120.) * .3 + .3), min(cloth, 1.));
  float clip = box(strap - vec2(0., .035), vec2(.05, .042), .014); c = mix(c, vec3(.36, .40, .47) + .5 * smoothstep(.03, .0, abs(strap.x + .02 - .03 * sin(time * .75))), smoothstep(px, -px, clip));

  if (d < .02) {
    vec2 k = uv / card * .5 + .5; vec4 face = texture(art, vec2((162. + k.x * 700.) / 2048., (12. + (1. - k.y) * 1000.) / 1024.)); vec3 ink = pow(face.rgb, vec3(2.2)) * arted;
    // Foil: fine engraved waves whose colour changes with the tilt.
    float wave = sin((uv.y + .06 * sin(uv.x * 14.)) * 240.) * .5 + .5, hue = uv.x * 1.5 + uv.y * .9 + yaw * 2.6 + time * .05, dark = 1. - smoothstep(.02, .3, dot(ink, vec3(.33)));
    vec3 foil = .5 + .5 * cos(TAU * (hue + vec3(0., .33, .67))); float band = exp(-sq((uv.x * .8 + uv.y * .55 - yaw * 2.1) * 3.6));
    ink += foil * dark * (.022 + .09 * wave * band) + vec3(.8, .92, 1.1) * band * .055;
    float lineAt = abs(k.y - .078), inBar = step(.1, k.x) * step(k.x, .9), full = step((k.x - .1) / .8, loaded);
    ink += inBar * (smoothstep(.0065, .005, lineAt) * mix(vec3(.03, .035, .05), tone() * 1.9, full) + full * tone() * .06 / (1. + sq(lineAt * 70.)));
    float beam = uv.y - scan, trail = beam > 0. ? exp(-beam * 9.) : 0.;
    ink += tone() * scanning * (1.9 * exp(-abs(beam) * 230.) + .22 * exp(-abs(beam) * 26.) + .10 * trail * (.6 + .4 * step(.5, fract(uv.x * 34.)) * step(.5, fract(uv.y * 34.))));
    ink += vec3(.1, .9, .42) * .34 * ok * (1. - soft(.18, .75, opened)) * exp(-sq((length(uv) - opened * 2.) * 3.));
    ink += vec3(.6, .72, .95) * .5 * smoothstep(.009, .002, abs(d + .004)) * (.35 + .65 * band + .3 * smoothstep(-.5, .8, uv.y));
    c = mix(c, ink, smoothstep(px, -px, d));
  }
  // Dust in the light.
  for (int i = 0; i < 3; i++) { float s = 5. + float(i) * 4.; vec2 g = q * s + vec2(time * (.10 + .05 * float(i)), -time * .16), id = floor(g), f = fract(g) - .5 - (vec2(hash(id), hash(id + 9.)) - .5) * .7; c += vec3(.55, .75, 1.) * smoothstep(.055, 0., length(f)) * step(.72, hash(id + 3.)) * (.16 + .2 * sin(time * 2. + hash(id) * 40.)); }
  c *= 1. - .45 * smoothstep(.9, 2.2, length(q / vec2(phone ? 1. : 1.4, phone ? 1.6 : 1.)));
  c *= ease(0., .6, time);
  float gone = 1. - soft(.95, 1.6, opened), solid = max(gone, d < 0. ? 1. - soft(1.3, 1.6, opened) : 0.);
  vec4 label = words((q - vec2(0., phone ? -1.0 : -.80)) / vec2(phone ? .84 : .54, phone ? .21 : .135), step(.0001, opened)) * soft(.4, 1., time) * (1. - soft(.8, 1.1, opened));
  result = label + vec4(film(c) + (hash(gl_FragCoord.xy + time) - .5) * .014, 1.) * solid * (1. - label.a);
}`;

/** Draws a way in on its own clock. It runs in a worker where it can, so building the room never makes it stutter. */
export function view(canvas: HTMLCanvasElement | OffscreenCanvas, way: Way, say: (heard: Heard) => void) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }) as WebGL2RenderingContext | null;
  let goal = 0, shown = 0, opened = 0, time = 0, last = 0, wide = 1, tall = 1, sharp = 1, quality = 1, slow = 0, timer = 0, drawn = 0, over = false, told = false;
  const built = gl && build(gl, way === 'vault' ? vault : pass);
  const step = (now: number) => {
    if (over) return;
    // A long pause is not a jump.
    const gap = last ? (now - last) / 1000 : 0, dt = Math.min(0.05, gap); last = now;
    time += dt; shown = advance(shown, goal, dt); if (shown >= 1) opened += dt;
    if (opened > 0.5 && !told) { told = true; say('opening'); }
    if (opened >= OPENING) { over = true; gl?.getExtension('WEBGL_lose_context')?.loseContext(); say('open'); return; }
    if (gl && built) {
      // Too much for this graphics card: fewer pixels, the same speed.
      if (gap > 0.026 && gap < 0.4 && time > 0.4) slow++; else slow = Math.max(0, slow - 0.5);
      if (slow > 7 && quality > 0.45) { quality *= 0.78; slow = 0; }
      const w = Math.max(1, Math.round(wide * sharp * quality)), h = Math.max(1, Math.round(tall * sharp * quality));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h); built.draw({ time, loaded: shown, opened, size: [w, h] });
      // The first ones are on the screen by now.
      if (++drawn === 3) say('drawn');
    }
    timer = requestAnimationFrame(step);
  };
  if (!built) say('none');
  timer = requestAnimationFrame(step);
  return {
    tell({ size, loaded, art, sky }: Tell) {
      if (size) { [wide, tall, sharp] = size; sharp = Math.min(sharp, Math.sqrt(2.1e6 / Math.max(1, wide * tall))); }
      if (loaded !== undefined) goal = loaded;
      if (art) built?.picture('art', art);
      if (sky) built?.picture('sky', sky);
    },
    stop() { over = true; cancelAnimationFrame(timer); },
  };
}

type Values = { time: number; loaded: number; opened: number; size: [number, number] };
function build(gl: WebGL2RenderingContext, source: string) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [kind, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }'], [gl.FRAGMENT_SHADER, source]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(shader)); return null; }
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program); gl.bindVertexArray(gl.createVertexArray());
  const spot = (name: string) => gl.getUniformLocation(program, name), names = ['art', 'sky'] as const;
  names.forEach((name, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.uniform1i(spot(name), unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  });
  const has = { art: 0, sky: 0 }, since = { art: 0, sky: 0 }, at = { size: spot('size'), time: spot('time'), loaded: spot('loaded'), opened: spot('opened'), art: spot('arted'), sky: spot('skied') };
  return {
    picture(name: 'art' | 'sky', image: ImageBitmap) {
      gl.activeTexture(gl.TEXTURE0 + names.indexOf(name)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      image.close(); has[name] = 1;
    },
    draw({ time, loaded, opened, size }: Values) {
      // Pictures fade in when they arrive.
      for (const name of names) { if (has[name] && !since[name]) since[name] = time || 0.001; gl.uniform1f(at[name], has[name] ? Math.min(1, (time - since[name]) / 0.35) : 0); }
      gl.uniform2f(at.size, ...size); gl.uniform1f(at.time, time); gl.uniform1f(at.loaded, loaded); gl.uniform1f(at.opened, opened);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
