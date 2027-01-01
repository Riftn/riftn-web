import { EVERY, LONG } from './beat';

/** His songs in public/square/busk: seconds long, beats a minute, and the second the first beat falls on. */
export const SONGS = [['night', 161.3, 104, 0.21], ['gerald', 131.7, 132, 0.03], ['left', 173.4, 72, 0.79], ['boots', 183.4, 120, 0.1], ['hello', 171, 96, 0.46], ['tuppence', 160.2, 112, 0.11], ['minutes', 148.5, 88, 0.62], ['home', 155.9, 84, 0.55]] as const;
/** What he says, all in chat.mp3: where each line starts, and how long it takes. First what goes before a song, then thanks, small talk, and the last word. */
const BEFORE = [[0, 4.34], [4.59, 3.94], [8.78, 6.38], [15.41, 5.64], [21.3, 4.04], [25.59, 3.2], [29.04, 3.4]], THANKS = [[32.69, 5.66], [38.6, 5.38], [44.23, 5.32]], SMALL = [[49.8, 5.48], [55.53, 3.2]], TEA = [58.98, 3.56];
/** A breath between two lines, and between a line and a song. */
const BREATH = 0.9;

/** Something he sings or says. at: seconds into his set. from: seconds into the file. */
export type Turn = { file: string; at: number; from: number; long: number; song: number };

/**
 * His set number n, one between every two light shows: a word or two, a song,
 * and some more words, as many as there is room for. Everybody works out the
 * same one from the clock, so nobody has to be told what he is singing.
 */
export function programme(n: number): Turn[] {
  const song = n % SONGS.length, [file, length] = SONGS[song], set: Turn[] = []; let at = LONG, room = EVERY - LONG - length - 1.2;
  const say = ([from, long]: readonly number[], spare = 0) => { if (long + BREATH > room - spare) return false; set.push({ file: 'chat', at, from, long, song: -1 }); at += long + BREATH; room -= long + BREATH; return true; };
  // The longer songs leave time for a short hello and one line after.
  let said = 0; for (let i = 0; i < BEFORE.length && said < 2; i++) if (say(BEFORE[(n * 2 + i) % BEFORE.length], said ? 20 : SMALL[1][1] + BREATH)) said++;
  set.push({ file, at, from: 0, long: length, song }); at += length + BREATH;
  const thanked = say(THANKS[n % THANKS.length]); if (!say(SMALL[n % SMALL.length])) { if (!thanked) say(SMALL[1]); } say(TEA);
  return set;
}

let kept = -1, set: Turn[] = [];
/** Where he is in his set by the clock, in milliseconds: how far in, what he is doing if anything, and which song is his next. */
export function gig(clock: number) {
  const seconds = clock / 1000, n = Math.floor(seconds / EVERY), into = seconds - n * EVERY; if (n !== kept) { kept = n; set = programme(n); }
  return { into, turn: set.find(({ at, long }) => into >= at && into < at + long) ?? null, next: set.find(({ song }) => song >= 0)! };
}
/** Beats since the first one of the song, for the hand that strums. */
export const beats = ({ song }: Turn, into: number) => (into - SONGS[song][3]) * SONGS[song][2] / 60;
