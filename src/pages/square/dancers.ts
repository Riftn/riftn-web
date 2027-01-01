import * as T from 'three';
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
/** Their bodies. */
const CREW = [5, 17, 20, 8];
/** Where they stand on their floor, one way after the other: to the side, and towards whoever watches. */
type Spot = [number, number];
const SHAPES: Spot[][] = [
  [[-0.85, 0.75], [0.85, 0.75], [-1.75, -0.85], [1.75, -0.85]], [[-2.4, 0], [-0.8, 0], [0.8, 0], [2.4, 0]], [[0, 1.4], [-1.5, 0], [1.5, 0], [0, -1.4]],
  [[-1.75, 0.8], [1.75, 0.8], [-0.85, -0.8], [0.85, -0.8]], [[-2, 1.1], [-0.7, 0.35], [0.7, -0.4], [2, -1.15]],
];
const ORDERS = [0, 1, 2, 3].flatMap(a => [0, 1, 2, 3].filter(b => b !== a).flatMap(b => [0, 1, 2, 3].filter(c => c !== a && c !== b).map(c => [a, b, c, 6 - a - b - c])));
/** How long each dance goes on, so that it ends with a round of it, and the breath they take after it. */
export const SET: [Learnt, number][] = [['ymca', 9], ['robot', 11.4], ['rider', 12.4], ['shuffle', 7.5], ['swing', 10.3], ['arms', 8.3], ['spooky', 9.1], ['salsa', 9.2], ['house', 10.3], ['chicken', 9.6], ['twist', 9.5], ['zombie', 5.9], ['bounce', 6.5], ['jive', 9.6], ['footwork', 8.4]];
/** The dye that gives all of them cream sleeves and black gloves when it is cold. */
const WOOL = 0.944;
const REST = 2.8, BOW = 5;
export const ROUND = SET.reduce((sum, [, long]) => sum + long + REST, BOW);
/** Who stands where during each dance. They go the shortest way to the next shape that keeps them out of each other's way. */
export const PLACES: Spot[][] = [SHAPES[0]];
/** How far everybody goes from one to the other. Going close past somebody counts as a long way round. */
const effort = (from: Spot[], to: Spot[]) => {
  let sum = 0, tight = 0;
  for (let i = 0; i < 4; i++) sum += Math.hypot(to[i][0] - from[i][0], to[i][1] - from[i][1]) ** 2;
  for (let go = 0.1; go < 1; go += 0.1) {
    const now = from.map(([x, z], i) => [x + (to[i][0] - x) * go, z + (to[i][1] - z) * go]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) tight = Math.max(tight, 1 - Math.hypot(now[i][0] - now[j][0], now[i][1] - now[j][1]));
  }
  return sum + tight * 200;
};
for (let k = 1; k < SET.length; k++) {
  const shape = SHAPES[k % SHAPES.length], all = ORDERS.map(order => order.map(to => shape[to])), cost = (to: Spot[]) => effort(PLACES[k - 1], to) + (k === SET.length - 1 ? effort(to, PLACES[0]) : 0);
  PLACES.push(all.reduce((best, one) => cost(one) < cost(best) ? one : best));
}
/** Dances they start one after the other, so that it runs through the row. */
const RIPPLE = new Set<Move>(['arms', 'zombie', 'robot']);

/** What they do at a time of day, in seconds. set: which dance it is, or was. rest: how far they are into the breath after it, or nought. */
export function dancing(now: number): { move: Move; at: number; done: number; set: number; rest: number } {
  let t = now % ROUND;
  for (const [set, [move, long]] of SET.entries()) {
    if (t < long) return { move, at: t, done: -1, set, rest: 0 };
    t -= long; if (t < REST) return { move: set % 2 ? 'hips' : 'stand', at: t, done: -1, set, rest: t / REST }; t -= REST;
  }
  return { move: 'cheer', at: t, done: Math.floor(now / ROUND), set: 0, rest: 0 };
}

export function dancers(people: People) {
  const face = heading(FLOOR), c = Math.cos(face), s = Math.sin(face); let clapped = -1;
  const spot = ([side, front]: Spot): Spot => [FLOOR.x + c * side + s * front, FLOOR.z - s * side + c * front];
  CREW.forEach((body, i) => people.cast(FIRST + i, body, 0, [...spot(PLACES[0][i]), face], 1, 0, WOOL));
  return {
    /** now: the time of day in milliseconds. */
    step(now: number, play?: Play) {
      const { move, at, done, set, rest } = dancing(now / 1000), next = (set + 1) % SET.length;
      CREW.forEach((_, i) => {
        const one = people.people.get(FIRST + i); if (!one) return;
        // In between they walk to where the next one begins.
        const [ax, az] = spot(PLACES[set][i]), [bx, bz] = spot(PLACES[next][i]), far = Math.hypot(bx - ax, bz - az), go = T.MathUtils.clamp((rest - 0.08) / 0.78, 0, 1), walks = rest > 0.08 && go < 1 && far > 0.35;
        one.x = one.toX = ax + (bx - ax) * (rest ? go : 0); one.z = one.toZ = az + (bz - az) * (rest ? go : 0); one.toFace = walks ? Math.atan2(bx - ax, bz - az) : face;
        const turn = one.toFace - one.face; one.face += Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.16;
        // Nobody is ever quite on the beat.
        people.direct(FIRST + i, walks ? 'walk' : move, Math.max(0, at - i * (RIPPLE.has(move) ? 0.16 : 0.035)), walks ? 0.3 : 0.45, 1);
      });
      if (done >= 0 && done !== clapped) { clapped = done; if (at < 2) play?.('fx-clap', FLOOR.x, 1.4, FLOOR.z, at); }
    },
  };
}
