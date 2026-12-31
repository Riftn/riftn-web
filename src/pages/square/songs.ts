import { BEAT } from './beat';
import { chord } from './carols';

/** What plays as the year turns, four chords to a round. riff: when a note of the tune comes, in beats, and which note of the chord it is. */
const CHORDS = 'F C Dm B-'.split(' ').map(chord), RIFF: [number, number][][] = [[[0, 2], [0.75, 1], [1.5, 2], [2.5, 0]], [[0, 1], [0.75, 2], [1.5, 1], [3, 0]]];
/** One bar. */
export const BAR = BEAT * 4;
export type Part = { chord: number[]; tune: { at: number; step: number }[]; bells: boolean; last: boolean };

/** What sounds in a bar, counted from the beginning of time so that everybody hears the same one. */
export function part(n: number): Part {
  const tones = CHORDS[n % 4], up = tones.slice(1);
  return { chord: tones, bells: Math.floor(n / 8) % 2 > 0, last: n % 8 === 7, tune: RIFF[n % 2].map(([at, which]) => ({ at, step: up[which % up.length] + 12 })) };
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
