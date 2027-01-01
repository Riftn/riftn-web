/** The light show and its tune share one clock. Seconds a beat, and seconds each of the five parts lasts: sixteen beats. */
export const BEAT = 9 / 16, PART = BEAT * 16;
/** Seconds from one show to the next: often while nobody speaks, with room for a whole song at the music stand in between, and five times an hour while somebody does. How long one lasts. */
export const EVERY = 240, SELDOM = 720, LONG = PART * 5 + 2;
