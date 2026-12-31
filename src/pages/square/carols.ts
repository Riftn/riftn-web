/**
 * Old carols, long out of copyright, for the light show around Christmas. A bar
 * is eight eighths: every note is its name, its octave and how many eighths it
 * lasts, and every bar has one chord, or one for each half.
 */
const SHEETS = [
  // Deck the halls.
  ['c5:3 b-4:1 a4:2 g4:2 | f4:2 g4:2 a4:2 f4:2 | g4:1 a4:1 b-4:1 g4:1 a4:3 g4:1 | f4:2 e4:2 f4:4 |'
    + 'c5:3 b-4:1 a4:2 g4:2 | f4:2 g4:2 a4:2 f4:2 | g4:1 a4:1 b-4:1 g4:1 a4:3 g4:1 | f4:2 e4:2 f4:4 |'
    + 'g4:3 a4:1 b-4:2 g4:2 | a4:3 b-4:1 c5:2 g4:2 | a4:1 b4:1 c5:2 d5:1 e5:1 f5:2 | e5:2 d5:2 c5:4 |'
    + 'c5:3 b-4:1 a4:2 g4:2 | f4:2 g4:2 a4:2 f4:2 | d5:1 d5:1 d5:1 d5:1 c5:3 b-4:1 | a4:2 g4:2 f4:4',
  'F | F | C7 F | C7 F | F | F | C7 F | C7 F | C7 | F C7 | F Dm | G7 C | F | F | B- F | C7 F'],
  // Jingle bells, from "jingle bells".
  ['b4:2 b4:2 b4:4 | b4:2 b4:2 b4:4 | b4:2 d5:2 g4:3 a4:1 | b4:8 | c5:2 c5:2 c5:3 c5:1 | c5:2 b4:2 b4:2 b4:1 b4:1 | b4:2 a4:2 a4:2 b4:2 | a4:4 d5:4 |'
    + 'b4:2 b4:2 b4:4 | b4:2 b4:2 b4:4 | b4:2 d5:2 g4:3 a4:1 | b4:8 | c5:2 c5:2 c5:3 c5:1 | c5:2 b4:2 b4:2 b4:1 b4:1 | d5:2 d5:2 c5:2 a4:2 | g4:8',
  'G | G | G | G | C | G | A7 | D7 | G | G | G | G | C | G | D7 | G'],
  // Angels we have heard on high.
  ['a4:2 a4:2 a4:2 c5:2 | c5:3 b-4:1 a4:4 | a4:2 g4:2 a4:2 c5:2 | a4:3 g4:1 f4:4 |'
    + 'c5:4 d5:1 c5:1 b-4:1 a4:1 | b-4:4 c5:1 b-4:1 a4:1 g4:1 | a4:4 b-4:1 a4:1 g4:1 f4:1 | g4:3 c4:1 c4:4 | f4:2 g4:2 a4:2 b-4:2 | a4:4 g4:4 |'
    + 'c5:4 d5:1 c5:1 b-4:1 a4:1 | b-4:4 c5:1 b-4:1 a4:1 g4:1 | a4:4 b-4:1 a4:1 g4:1 f4:1 | g4:3 c4:1 c4:4 | f4:2 g4:2 a4:2 b-4:2 | a4:4 g4:4 | f4:8',
  'F | C7 F | F | C7 F | F Dm | Gm C7 | F B- | C | F | F C | F Dm | Gm C7 | F B- | C | F | F C7 | F'],
];
/** Auld lang syne, as old as the rest. */
const AULD = [
  'f4:6 c4:2 | f4:3 f4:1 f4:2 a4:2 | g4:3 f4:1 g4:2 a4:2 | f4:3 f4:1 a4:2 c5:2 | d5:6 d5:2 | c5:3 a4:1 a4:2 f4:2 | g4:3 f4:1 g4:2 a4:2 | f4:3 d4:1 d4:2 c4:2 | f4:6 d5:2 |'
    + 'c5:3 a4:1 a4:2 f4:2 | g4:3 f4:1 g4:2 d5:2 | c5:3 a4:1 a4:2 c5:2 | d5:6 d5:2 | c5:3 a4:1 a4:2 f4:2 | g4:3 f4:1 g4:2 a4:2 | f4:3 d4:1 d4:2 c4:2 | f4:8',
  'F | F | C7 | F | B- | F | C7 | B- C7 | F | F | C7 | F | B- | F | C7 | B- C7 | F'];
/** Steps from the A below middle C. */
const NAMES: Record<string, number> = { c: 3, d: 5, e: 7, f: 8, g: 10, a: 12, b: 14 }, step = (name: string) => NAMES[name[0].toLowerCase()] - (name[1] === '-' ? 1 : 0);

export type Note = { step: number; at: number; long: number };
/** A bar: its notes with when they start and how long they last, in beats, and its two chords: the deep note, and those above it. */
export type Bar = { notes: Note[]; chords: number[][] };

export const chord = (name: string) => {
  const root = step(name), third = name.includes('m') ? 3 : 4, tones = [0, third, 7, ...(name.endsWith('7') ? [10] : [])];
  // Close together around middle C, so that one chord flows into the next.
  return [(root % 12) - 24, ...tones.map(tone => (root + tone + 2) % 12 - 2).sort((a, b) => a - b)];
};
const read = ([tune, under]: string[]): Bar[] => {
  const chords = under.split('|').map(bar => bar.trim().split(' ').map(chord));
  return tune.split('|').map((bar, n) => { let at = 0; return { chords: [chords[n][0], chords[n].at(-1)!], notes: bar.trim().split(' ').map(note => { const [name, long] = note.split(':'), one = { step: step(name) + (Number(name.at(-1)) - 4) * 12, at, long: Number(long) / 2 }; at += one.long; return one; }) }; });
};
export const carols = SHEETS.map(read);
/** What everybody sings when the year turns, verse and chorus. */
export const syne = read(AULD);
