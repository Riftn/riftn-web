import type { crowd } from './crowd';
import type { Learnt } from './dances';
import { FLOOR, heading } from './ground';
import type { Play } from './troupe';

/**
 * Four dancers near the way in. One dance after another, all four together, by the
 * time of day, so that everybody sees the same steps.
 */
type People = Awaited<ReturnType<typeof crowd>>;
type Move = Parameters<People['direct']>[1];
/** After the regulars, and below any other number in use. */
export const FIRST = 71020;
/** Their bodies, and where they stand on their floor: to the side, and towards whoever watches. */
const CREW: { body: number; at: [number, number] }[] = [{ body: 5, at: [-0.85, 0.75] }, { body: 17, at: [0.85, 0.75] }, { body: 20, at: [-1.75, -0.85] }, { body: 8, at: [1.75, -0.85] }];
/** How long each dance goes on, so that it ends with a round of it, and the breath they take after it. */
export const SET: [Learnt, number][] = [['ymca', 9], ['robot', 11.4], ['rider', 12.4], ['shuffle', 7.5], ['swing', 10.3], ['arms', 8.3], ['spooky', 9.1], ['salsa', 9.2], ['house', 10.3], ['chicken', 9.6], ['twist', 9.5]];
/** The dye that gives all of them cream sleeves and black gloves when it is cold. */
const WOOL = 0.944;
const REST = 2.6, BOW = 5;
export const ROUND = SET.reduce((sum, [, long]) => sum + long + REST, BOW);

/** What they do at a time of day, in seconds. */
export function dancing(now: number): { move: Move; at: number; done: number } {
  let t = now % ROUND;
  for (const [k, [move, long]] of SET.entries()) {
    if (t < long) return { move, at: t, done: -1 };
    t -= long; if (t < REST) return { move: k % 2 ? 'hips' : 'stand', at: t, done: -1 }; t -= REST;
  }
  return { move: 'cheer', at: t, done: Math.floor(now / ROUND) };
}

export function dancers(people: People) {
  const face = heading(FLOOR), c = Math.cos(face), s = Math.sin(face); let clapped = -1;
  CREW.forEach(({ body, at: [side, front] }, i) => people.cast(FIRST + i, body, 0, [FLOOR.x + c * side + s * front, FLOOR.z - s * side + c * front, face], 1, 0, WOOL));
  return {
    /** now: the time of day in milliseconds. */
    step(now: number, play?: Play) {
      const { move, at, done } = dancing(now / 1000);
      // Nobody is ever quite on the beat.
      CREW.forEach((_, i) => people.direct(FIRST + i, move, Math.max(0, at - i * 0.035), 0.45));
      if (done >= 0 && done !== clapped) { clapped = done; if (at < 2) play?.('fx-clap', FLOOR.x, 1.4, FLOOR.z, at); }
    },
  };
}
