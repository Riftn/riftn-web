const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('season');
/** From December to February there is snow on the square, the same for everybody. `?season=autumn`, `winter` or `snow` shows another one: `snow` is winter after Christmas. */
export const winter = asked ? asked !== 'autumn' : [11, 0, 1].includes(new Date().getUTCMonth());
/** The fir by the town hall stands until Twelfth Night. */
export const festive = asked ? asked === 'winter' : new Date().getUTCMonth() === 11 || new Date().getUTCMonth() === 0 && new Date().getUTCDate() < 7;
/** The pictures and films of the square: with the fir, in plain snow, or among the leaves. */
export const scene = festive ? '-fir' : winter ? '-snow' : '';
