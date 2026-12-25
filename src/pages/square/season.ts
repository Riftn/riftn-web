const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('season');
/** From December to February there is snow on the square, the same for everybody. `?season=autumn` or `winter` shows the other one. */
export const winter = asked ? asked === 'winter' : [11, 0, 1].includes(new Date().getUTCMonth());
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
  }`;
/** The fir by the town hall stands until Twelfth Night. */
export const festive = asked ? winter : new Date().getUTCMonth() === 11 || new Date().getUTCMonth() === 0 && new Date().getUTCDate() < 7;
