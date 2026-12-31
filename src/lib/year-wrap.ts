/** The year in the wrap up at /<link>/2026wrapup. */
export const WRAP_YEAR = 2026;

/** The button to it stays on your own profile until the end of January. */
export const wrapUpInSeason = (now = new Date()) => now < new Date(WRAP_YEAR + 1, 1, 1);

export const wrapUpPath = (name: string) => `/${name}/${WRAP_YEAR}wrapup`;

/** The random part of a wrap up link. A username opens your own too, and is swapped for it. */
export const isWrapUpCode = (part: string) => /^[A-Za-z0-9]{18}$/.test(part);

/**
 * True on the wrap up page the phone app shows full screen (year-app.ts). The
 * app has its own greetings and prompts, so the website's stay away there.
 */
export const wrapUpInApp = () => typeof window !== 'undefined' && !!(window as { __riftnYearApp?: boolean }).__riftnYearApp;
