import { BEAT } from './beat';
import { chord } from './carols';

/** What the music stand plays, written for it, four chords to a round. riff: when a note of the tune comes, in beats, and which note of the chord it is. */
const SHEETS: { chords: string; riff: [number, number][][] }[] = [
  { chords: 'F C Dm B-', riff: [[[0, 2], [0.75, 1], [1.5, 2], [2.5, 0]], [[0, 1], [0.75, 2], [1.5, 1], [3, 0]]] },
  { chords: 'Dm7 G7 C Am7', riff: [[[0.5, 3], [1.5, 2], [2, 1], [3.5, 2]], [[0.5, 2], [1, 1], [2.5, 0]]] },
  { chords: 'Am F C G', riff: [[[0, 0], [1, 1], [1.5, 2], [2.5, 1]], [[0, 2], [1.5, 1], [2, 0], [3, 1]]] },
  { chords: 'B- C Am Dm', riff: [[[0, 1], [0.5, 2], [1.5, 0], [3, 2]], [[0.75, 1], [1.5, 2], [2.25, 1], [3, 0]]] },
];
/** One bar, and how many until the stand turns to the next song: three minutes, like the light show. */
export const BAR = BEAT * 4, ROUND = 80;
export type Part = { chord: number[]; tune: { at: number; step: number }[]; drums: number; bass: boolean; bells: boolean; last: boolean };

/**
 * What sounds in a bar, counted from the beginning of time so that everybody
 * hears the same one. party: New Year, when it is always the first song and in full.
 */
export function part(n: number, party = false): Part {
  const at = n % ROUND, song = SHEETS[party ? 0 : Math.floor(n / ROUND) % SHEETS.length], tones = song.chords.split(' ').map(chord)[n % 4], up = tones.slice(1), eight = Math.floor(at / 8);
  // It builds up, steps back in the middle, comes back whole, and thins out for the next one.
  const [drums, tune, bells] = party ? [2, true, eight % 2 > 0] : ([[1, false, true], [2, true, false], [2, false, true], [2, true, false], [2, false, false], [2, true, true], [0, false, true], [1, true, false], [2, true, true], [1, false, true]] as const)[eight];
  return { chord: tones, drums, bass: drums > 0, bells, last: at % 8 === 7, tune: tune ? song.riff[n % 2].map(([when, which]) => ({ at: when, step: up[which % up.length] + 12 })) : [] };
}

/** Which bars to start now, each of them once, a moment before it sounds. now: seconds by the clock, or null while there is silence. */
export function queue() {
  const AHEAD = 0.35; let next = -1;
  return (now: number | null) => {
    if (now === null) { const over = next >= 0; next = -1; return { fresh: false, over, list: [] as number[] }; }
    // It starts anew after a pause, or after a page that slept.
    const fresh = next < 0 || now > (next + 1) * BAR || now < (next - 1) * BAR - AHEAD - 0.1, list: number[] = [];
    if (fresh) next = Math.ceil(now / BAR - 0.05);
    while (next * BAR < now + AHEAD) list.push(next++);
    return { fresh, over: false, list };
  };
}
