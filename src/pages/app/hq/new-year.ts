import { desks } from './floor';

/** When the page opened, for looking at midnight ahead of time. */
const opened = Date.now();
/** `?ny=60` moves midnight to a minute after the page opened, `?ny=0` shows HQ without the New Year. */
const asked = () => { const value = new URLSearchParams(location.search).get('ny'); return value === null || value === '' ? undefined : Number(value); };

/** How long after midnight someone who walks in still gets the party. */
export const LATE_MS = 10 * 60000;
/** The team dances this long at midnight, and the sky is full for as long. */
export const PARTY_SECONDS = 62;

/** Midnight where the visitor is, on whichever side of it we are: from the morning of the 31st until the end of 2 January. */
export function newYear(now = Date.now(), midnight = asked()): { year: number; since: number } | undefined {
  const date = new Date(now), year = date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear();
  if (midnight !== undefined) return midnight > 0 ? { year, since: now - opened - midnight * 1000 } : undefined;
  if (!(date.getMonth() === 11 && date.getDate() === 31) && !(date.getMonth() === 0 && date.getDate() <= 2)) return;
  return { year, since: now - new Date(year, 0, 1).getTime() };
}

const SEEN = 'riftn.hqNewYear';
/** Midnight comes once: a refresh right after it does not start it again. A look ahead of time does not count as having seen it. */
export function welcomed(year: number) { if (asked() !== undefined) return false; try { return localStorage.getItem(SEEN) === String(year); } catch { return false; } }
export function welcome(year: number) { if (asked() === undefined) try { localStorage.setItem(SEEN, String(year)); } catch { /* This visit only. */ } }

/** What each of them says, first the one they all shout together. Recorded as `year-<place>.mp3`. */
export const wishes: string[][] = [
  ['Happy New Year!', "Happy New Year! It smells brand new! I can't even smell!", 'New year! New wiggles! Happy New Year!', 'Boom! Did you see that one? Happy New Year!'],
  ['Happy New Year!', 'Happy New Year, everyone. You look lovely in this light.', 'Make a wish. I already made mine. Happy New Year.', 'Happy New Year. Look up. Those are for you.'],
  ['Happy New Year!', 'Happy New Year! Somebody hug me! Mind the elbows!', 'New year, same me, shinier bolts! Happy New Year!', 'That is the good kind of explosion! Happy New Year!'],
  ['Happy New Year!', 'Happy New Year! Turn it up! Turn it all the way up!', 'New year loaded! Happy New Year!', 'Best seats in the city! Happy New Year!'],
  ['Happy New Year!', 'Happy New Year, team. Take the night off. Most of it.', 'Another trip around the sun. Happy New Year, everyone.', 'I have been waiting all year to say this. Happy New Year.'],
  ['Happy New Year!', "Happy New Year! Who's got a broom? I'm just asking.", 'A whole new year! What was wrong with the old one? Happy New Year!', 'Happy New Year! Stand back from the loud ones, would you?'],
];
/** Who calls out each second before midnight. Recorded as `count-<second>.mp3`. */
export const counts: Record<number, [who: number, word: string]> = {
  10: [4, 'Ten.'], 9: [1, 'Nine.'], 8: [2, 'Eight!'], 7: [3, 'Seven!'], 6: [5, 'Six!'], 5: [0, 'Five!'], 4: [4, 'Four.'], 3: [1, 'Three.'], 2: [2, 'Two!'], 1: [0, 'One!'],
};
export const voice = (who: number, line: string) => desks[who].name.toLowerCase() + '/' + line;
/** Every recording of the night, to have here before it is needed. */
export const recordings = [...Object.entries(counts).map(([second, [who]]) => voice(who, 'count-' + second)), ...wishes.flatMap((all, who) => all.map((_, i) => voice(who, 'year-' + i)))]
  .map(name => '/sounds/hq/voices/' + name + '.mp3');
