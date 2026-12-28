/** The light show and its tune share one clock. Seconds a beat, and seconds each of the five parts lasts: sixteen beats. */
export const BEAT = 9 / 16, PART = BEAT * 16;
/** Seconds from one show to the next: often while nobody speaks, and only at the quarters while somebody does. How long one lasts. */
export const EVERY = 180, SELDOM = 900, LONG = PART * 5 + 2;
/** Whole seconds until the next show, by the clock. Nought while one is on. */
export const wait = (now: number, hosting: boolean) => { const every = hosting ? SELDOM : EVERY, into = now / 1000 % every; return into < LONG ? 0 : Math.ceil(every - into); };
