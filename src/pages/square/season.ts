const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('season');
/** From December to February there is snow on the square, the same for everybody. `?season=autumn`, `winter` or `snow` shows another one: `snow` is winter after Christmas. */
export const winter = asked ? asked !== 'autumn' : [11, 0, 1].includes(new Date().getUTCMonth());
/** One line of a shader or another, by the season. */
export const seasonal = (snow: string, leaves = '') => winter ? snow : leaves;

/** What snow does to light, for whatever it lies on. */
export const WHITE = 'vec3(.6, .66, .77)';
/**
 * How high the snow lies on the stones: deep along the kerb, trodden down on the
 * way to the stairs and wherever people gather. Stones stick out of it where they
 * are higher. Needs `places` and `reaches`, and `cloudy`.
 */
export const lying = (corners: number) => `
  float lying(vec2 p, float out_) {
    float deep = .9 + .35 * smoothstep(.55, 1., out_) + .62 * (cloudy(p * .13 + 2.) - .5) + .42 * (cloudy(p * .55 + 7.) - .5), worn = smoothstep(3.2, .9, abs(p.x) + 2.2 * (cloudy(p * .4) - .5)) * smoothstep(17., 8., p.y), loose = 2.6 * (cloudy(p * .5 + 3.) - .5);
    for (int i = 0; i < ${corners}; i++) worn = max(worn, smoothstep(6., 3.5, distance(p, places[i].xz) * 7.5 / reaches[i] + loose));
    return deep - .55 * worn;
  }
  /** Noise that also says which way it goes up. */
  vec3 rolling(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); float a = grain(i), b = grain(i + vec2(1, 0)), c = grain(i + vec2(0, 1)), k = a - b - c + grain(i + vec2(1, 1));
    return vec3(6. * f * (1. - f) * (vec2(b, c) - a + k * u.yx), a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y);
  }
  /** What the wind made of it: how it slopes, and how high it is, from heaps down to the crust. Nothing finer than a dot of the screen is worked out: that is what edge is. */
  vec3 blown(vec2 p, float edge) {
    vec3 sum = vec3(0.); float size = 1.1, much = .5;
    for (int i = 0; i < 4; i++) { float seen_ = smoothstep(.7, .2, edge * size); if (seen_ <= 0.) break; vec3 one = rolling(p * size + float(i) * 7.3); sum += vec3(one.xy * .085, (one.z - .5) * much) * seen_; size *= 3.2; much *= .5; p = mat2(.8, .6, -.6, .8) * p; }
    return sum;
  }
  /** Old footprints, one to a square of half a metre at most: the slope of their edge, and how deep. */
  vec3 trodden(vec2 p) {
    vec2 id = floor(p * 2.3), at = (fract(p * 2.3) - .5) / 2.3; float some = grain(id + 3.), a = grain(id + 11.) * 6.283, s = sin(a), c = cos(a); if (some > .62) return vec3(0.);
    at = mat2(c, -s, s, c) * (at + (vec2(some * 1.6, grain(id + 5.)) - .5) * .1); vec2 e = at / vec2(.052 + .012 * step(0., at.y), .125); float d = length(e), rim = smoothstep(1.25, 1., d) * smoothstep(.62, .95, d);
    return vec3(mat2(c, s, -s, c) * (e / max(d, .01)) * rim, smoothstep(1.05, .8, d));
  }
  /** Crystals: each its own way round, and only the one that is turned just right throws a lamp back at you. */
  float glitter(vec2 p, vec3 v, float edge) {
    float sum = 0.; for (int i = 0; i < 2; i++) { float size = i == 0 ? 120. : 52.; vec2 id = floor(p * size), at = fract(p * size) - .5; float a = grain(id + 1.7), b = grain(id + 8.1); at += (vec2(a, b) - .5) * .6; float turn = sin((a * 40. + v.x * 23. + v.z * 17.) + b * 90.); sum += smoothstep(.965, 1., turn) * step(.86, grain(id + 4.4)) * smoothstep(.2 + edge * size * .5, .05, length(at)) * smoothstep(1.3, .5, edge * size) * (i == 0 ? 1. : .8); }
    return sum;
  }`;
/** The fir by the town hall stands until Twelfth Night. */
export const festive = asked ? asked === 'winter' : new Date().getUTCMonth() === 11 || new Date().getUTCMonth() === 0 && new Date().getUTCDate() < 7;
/** The pictures and films of the square: with the fir, in plain snow, or among the leaves. */
export const scene = festive ? '-fir' : winter ? '-snow' : '';
