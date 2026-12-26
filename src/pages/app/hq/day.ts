/** The team's day, by the clock in London, so everybody sees the same one. */
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/** Minutes since midnight in London. */
export function londonMinutes(now = Date.now()) {
  const part = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, Number(value)]));
  return part.hour * 60 + part.minute + part.second / 60;
}

const HALF = 30, NOON = 12 * 60;
/** When each of the five goes for lunch. Echo and Juno go together, so between eleven and one there are always three at work. Legal eats at his desk. */
export const lunches = [NOON - 60, NOON - 30, NOON, NOON - 60, NOON + 30, null];
/** Who to go to instead: two who are at their desks then and know their way around. */
export const covers = [[1, 4], [2, 0], [1, 3], [2, 4], [0, 1], [0, 4]];
const SMOKER = 2, LIT = 5, HOURS = 3;

/** What everyone is up to. Kai lights one after his food, and one every three hours at his desk. */
export function dayPlan(minutes: number): { lunch: boolean; smoke: boolean }[] {
  return lunches.map((start, who) => {
    const eating = start === null ? -1 : minutes - start, lunch = eating >= 0 && eating < HALF;
    return { lunch, smoke: who === SMOKER && (lunch ? eating >= HALF - 7 : minutes % (HOURS * 60) < LIT) };
  });
}

/** Look at another time of day with `&at=12:10` in the address. */
export function minutesNow(search = location.search) {
  const asked = /[?&]at=(\d{1,2})(?::|%3A)(\d{2})\b/i.exec(search);
  return asked ? Number(asked[1]) * 60 + Number(asked[2]) : londonMinutes();
}
