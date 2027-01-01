import * as T from 'three';
import type { crowd } from './crowd';
import { WEARS } from './costume';
import type { Learnt } from './dances';
import { FLOOR, heading, REVUE } from './ground';
import { trilbies } from './kit';
import type { Play } from './troupe';

/**
 * Two crews across from each other, four dancers each, every crew in an outfit of
 * its own. One dance after another, all four together, by the time of day, so that
 * everybody sees the same steps.
 */
type People = Awaited<ReturnType<typeof crowd>>;
type Move = Parameters<People['direct']>[1];
/** After the regulars, and below any other number in use. */
export const FIRST = 71020;
/** Their bodies. */
const CREW = [5, 17, 20, 11];
/** Where they stand on their floor, one way after the other: to the side, and towards whoever watches. */
type Spot = [number, number];
const SHAPES: Spot[][] = [
  [[-0.85, 0.75], [0.85, 0.75], [-1.75, -0.85], [1.75, -0.85]], [[-2.4, 0], [-0.8, 0], [0.8, 0], [2.4, 0]], [[0, 1.4], [-1.5, 0], [1.5, 0], [0, -1.4]],
  [[-1.75, 0.8], [1.75, 0.8], [-0.85, -0.8], [0.85, -0.8]], [[-2, 1.1], [-0.7, 0.35], [0.7, -0.4], [2, -1.15]],
];
const ORDERS = [0, 1, 2, 3].flatMap(a => [0, 1, 2, 3].filter(b => b !== a).flatMap(b => [0, 1, 2, 3].filter(c => c !== a && c !== b).map(c => [a, b, c, 6 - a - b - c])));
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
type Turns = [Learnt, number][];
/** How long they rest, how long they bow, and how far a walk goes in a second. */
const REST = 2.8, BOW = 5, WALKS = 1.35;
/** Everything a crew does. `turns` says how long each dance goes on, so that it ends with a round of it. In between they take a breath. */
function crew(first: number, floor: typeof FLOOR, bodies: number[], wears: number, late: number, turns: Turns) {
  const round = turns.reduce((sum, [, long]) => sum + long + REST, BOW);
  // Who stands where during each dance. They go the shortest way to the next shape that keeps them out of each other's way.
  const places: Spot[][] = [SHAPES[0]];
  for (let k = 1; k < turns.length; k++) {
    const shape = SHAPES[k % SHAPES.length], all = ORDERS.map(order => order.map(to => shape[to])), cost = (to: Spot[]) => effort(places[k - 1], to) + (k === turns.length - 1 ? effort(to, places[0]) : 0);
    places.push(all.reduce((best, one) => cost(one) < cost(best) ? one : best));
  }
  return { first, floor, bodies, wears, late, turns, round, places };
}
export type Crew = ReturnType<typeof crew>;
export const CREWS = [
  crew(FIRST, FLOOR, [5, 17, 20, 11], WEARS.neon, 0, [['robot', 11.4], ['shuffle', 7.5], ['waves', 8.6], ['tut', 8.6], ['house', 10.3], ['locking', 8.6], ['spooky', 9.1], ['machine', 8.6], ['footwork', 8.4], ['arms', 8.3], ['moonwalk', 8.6], ['zombie', 5.9], ['bounce', 6.5], ['rider', 12.4]]),
  crew(FIRST + 4, REVUE, [9, 16, 12, 8], WEARS.revue, 31, [['swing', 10.3], ['kicks', 10.8], ['spins', 8.4], ['ymca', 9], ['charleston', 9.9], ['salsa', 9.2], ['twist', 9.5], ['shimsham', 9.6], ['jive', 9.6], ['chicken', 9.6], ['boogaloo', 8.6], ['rider', 12.4], ['footwork', 8.4]]),
];
/** The heads of the crew in hats: where the middle is under the brim, and how wide. */
const HEADS: Record<number, { crown: [number, number, number]; wide: number }> = { 9: { crown: [0, 1.64, -0.02], wide: 0.95 }, 16: { crown: [0, 1.728, -0.012], wide: 1 }, 12: { crown: [0, 1.728, -0.012], wide: 1 }, 8: { crown: [0, 1.64, -0.02], wide: 0.95 } };
/** Dances they start one after the other, so that it runs through the row. */
const RIPPLE = new Set<Move>(['arms', 'zombie', 'robot', 'waves', 'charleston']);

/** What a crew does at a time of day, in seconds. set: which dance it is, or was. rest: how far they are into the breath after it, or nought. */
export function dancing({ turns, round, late }: Crew, now: number): { move: Move; at: number; done: number; set: number; rest: number } {
  let t = (now + late) % round;
  for (const [set, [move, long]] of turns.entries()) {
    if (t < long) return { move, at: t, done: -1, set, rest: 0 };
    t -= long; if (t < REST) return { move: set % 2 ? 'hips' : 'stand', at: t, done: -1, set, rest: t / REST }; t -= REST;
  }
  return { move: 'cheer', at: t, done: Math.floor((now + late) / round), set: 0, rest: 0 };
}

export function dancers(people: People, scene: T.Scene, cloth: T.Material) {
  const all = CREWS.map(one => {
    const { first, floor, bodies, wears, places } = one, face = heading(floor), c = Math.cos(face), s = Math.sin(face), spot = ([side, front]: Spot): Spot => [floor.x + c * side + s * front, floor.z - s * side + c * front];
    const rows = bodies.map((body, i) => people.cast(first + i, body, wears, [...spot(places[0][i]), face], 1, 0)); return { ...one, face, spot, rows, clapped: -1 };
  });
  let was = 0;
  scene.add(trilbies(all[1].bodies.map((body, i) => ({ row: all[1].rows[i], ...HEADS[body] })), cloth));
  return {
    /** now: the time of day in milliseconds. */
    step(now: number, play?: Play) {
      const round = 1 - Math.exp(-10 * Math.min(0.1, Math.max(0, (now - was) / 1000))); was = now;
      for (const one of all) {
        const { first, floor, turns, places, face, spot } = one, { move, at, done, set, rest } = dancing(one, now / 1000), next = (set + 1) % turns.length;
        places[set].forEach((_, i) => {
          const who = people.people.get(first + i); if (!who) return;
          // In between they walk to where the next one begins.
          const [ax, az] = spot(places[set][i]), [bx, bz] = spot(places[next][i]), far = Math.hypot(bx - ax, bz - az), go = T.MathUtils.smoothstep(rest, 0.04, 0.84), walks = rest > 0 && go < 1 && far > 0.35;
          who.x = who.toX = ax + (bx - ax) * (rest ? go : 0); who.z = who.toZ = az + (bz - az) * (rest ? go : 0); who.toFace = walks ? Math.atan2(bx - ax, bz - az) : face;
          const turn = who.toFace - who.face; who.face += Math.atan2(Math.sin(turn), Math.cos(turn)) * round;
          // Nobody is ever quite on the beat.
          // Their feet go as far as they do.
          people.direct(first + i, walks ? 'walk' : move, walks ? far * go / WALKS : Math.max(0, at - i * (RIPPLE.has(move) ? 0.16 : 0.035)), walks || rest ? 0.3 : 0.45, 1);
        });
        if (done >= 0 && done !== one.clapped) { one.clapped = done; if (at < 2) play?.('fx-clap', floor.x, 1.4, floor.z, at); }
      }
    },
  };
}
