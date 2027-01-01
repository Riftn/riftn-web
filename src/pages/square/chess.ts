import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { crowd } from './crowd';
import { CHESS, inward } from './ground';
import { block, box, GOLD, LAMP, SHINE, surface, WARM, type Paint } from './kit';
import { nowhere, type lights } from './light';
import { LONG, REACHES } from './routines';
import { SELLERS } from './stalls';
import type { Play } from './troupe';

/**
 * Two tables with a game of chess on each. They are real games, move for move,
 * by the clock on the wall, so everybody who watches sees the same one.
 */
type People = Awaited<ReturnType<typeof crowd>>;
type Three = [x: number, y: number, z: number];
/** From where to where, in files and ranks. A king who goes two files takes the rook along. */
export const GAMES = [
  // Paris, 1858: at the opera, in the interval.
  'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8',
  // London, 1851: nearly everything given away, and won all the same.
  'e2e4 e7e5 f2f4 e5f4 f1c4 d8h4 e1f1 b7b5 c4b5 g8f6 g1f3 h4h6 d2d3 f6h5 f3h4 h6g5 h4f5 c7c6 g2g4 h5f6 h1g1 c6b5 h2h4 g5g6 h4h5 g6g5 d1f3 f6g8 c1f4 g5f6 b1c3 f8c5 c3d5 f6b2 f4d6 c5g1 e4e5 b2a1 f1e2 b8a6 f5g7 e8d8 f3f6 g8f6 d6e7',
].map(game => game.split(' ').map(move => [move.charCodeAt(0) - 97, +move[1] - 1, move.charCodeAt(2) - 97, +move[3] - 1] as [number, number, number, number]));
/** What stands where at the start: white first, pieces before pawns. */
export const MEN = Array.from({ length: 32 }, (_, i) => ({ kind: i % 16 < 8 ? 'rnbqkbnr'[i % 8] : 'p', black: i > 15 }));
/** Everybody's place after each move: file and rank, or file 9 and a number for what has been taken. */
export type State = [number, number][];
export const states = GAMES.map(moves => {
  let now: State = MEN.map(({ black, kind }, i) => [i % 8, kind === 'p' ? black ? 6 : 1 : black ? 7 : 0]); const all = [now], taken = [0, 0];
  for (const [f, r, tf, tr] of moves) {
    const next = now.map(at => [...at] as [number, number]), who = next.findIndex(at => at[0] === f && at[1] === r), loses = next.findIndex(at => at[0] === tf && at[1] === tr);
    if (loses >= 0) next[loses] = [9, taken[loses > 15 ? 1 : 0]++]; next[who] = [tf, tr];
    if (MEN[who].kind === 'k' && Math.abs(tf - f) === 2) { const rook = next.findIndex(at => at[1] === r && at[0] === (tf > f ? 7 : 0)); next[rook] = [tf > f ? 5 : 3, r]; }
    all.push(next); now = next;
  }
  return all;
});

/** Seconds for a move, and after the last one: time to shake a head, and to set up again. */
export const PACE = 6.5, AFTER = 18, SETS = 5;
/** When, in a move, the hand goes out, and when the piece leaves and lands. */
const OUT = PACE - LONG.reach0, LEAVES = OUT + 0.55, LANDS = OUT + 1.25;
/** What a table is up to, `s` seconds into the day. */
export function playing(table: number, s: number) {
  const moves = GAMES[table], long = moves.length * PACE + AFTER, late = s + table * 97, round = Math.floor(late / long), t = late - round * long, ply = Math.min(moves.length, Math.floor(t / PACE));
  return { t, round, ply, into: t - ply * PACE, over: ply === moves.length };
}

/** One square, and how high the table is. */
const WIDE = 0.078, TOP = 0.76, SITS = 0.74, APART = 1.28;
const spot = ([f, r]: [number, number], black: boolean): Three => f > 8 ? [(black ? 1 : -1) * (WIDE * 4 + 0.07 + Math.floor(r / 8) * 0.055), TOP + 0.002, ((r % 8) - 3.5) * 0.062 * (black ? 1 : -1)] : [(3.5 - f) * WIDE, TOP + 0.022, (r - 3.5) * WIDE];

const WOOD: Paint = [0.16, 0.065, 0.025], IRON: Paint = [0.035, 0.04, 0.045], IVORY: Paint = [0.78, 0.66, 0.46], EBONY: Paint = [0.05, 0.022, 0.016], RUG: Paint = [0.04, 0.12, 0.14];
/** Both tables with their stools, clock and lamp, as seen from white's right. */
function table(fine: boolean) {
  const { put, parts } = box(), round = fine ? 24 : 14, turned = (outline: number[][], x: number, z: number, paint: Paint) => put(new T.LatheGeometry(outline.map(([r, y]) => new T.Vector2(r, y)), round).translate(x, 0, z), paint, SHINE);
  put(new T.CylinderGeometry(1.15, 1.17, 0.02, 40).translate(0, 0.01, 0), RUG); put(new T.TorusGeometry(1.1, 0.012, 4, 48).rotateX(Math.PI / 2).translate(0, 0.02, 0), GOLD);
  turned([[0.27, 0.02], [0.27, 0.05], [0.09, 0.09], [0.045, 0.2], [0.07, 0.36], [0.04, 0.5], [0.06, 0.66], [0.2, 0.72]], 0, 0, IRON); put(block(0, TOP - 0.022, 0, 1.14, 0.044, 0.82), WOOD, SHINE);
  put(block(0, TOP + 0.005, 0, WIDE * 8 + 0.07, 0.03, WIDE * 8 + 0.07), EBONY, SHINE);
  for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) put(new T.PlaneGeometry(WIDE, WIDE).rotateX(-Math.PI / 2).translate((3.5 - f) * WIDE, TOP + 0.0215, (r - 3.5) * WIDE), (f + r) % 2 ? IVORY : [0.13, 0.045, 0.02]);
  for (const z of [-SITS - 0.04, SITS + 0.04]) { turned([[0, 0.4], [0.19, 0.4], [0.2, 0.43], [0.18, 0.465], [0, 0.47]], 0, z, [0.34, 0.03, 0.045]); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; put(new T.CylinderGeometry(0.014, 0.014, 0.41, 8).translate(Math.sin(a) * 0.14, 0.21, z + Math.cos(a) * 0.14), IRON, SHINE); } }
  // The clock with its two faces, and a lamp to play by.
  put(block(0.5, TOP + 0.05, 0, 0.07, 0.1, 0.2), WOOD, SHINE); for (const z of [-0.05, 0.05]) { put(new T.CircleGeometry(0.036, 20).rotateY(-Math.PI / 2).translate(0.464, TOP + 0.052, z), IVORY); put(new T.BoxGeometry(0.003, 0.028, 0.005).rotateX(z * 14).translate(0.462, TOP + 0.06, z), EBONY); put(new T.CylinderGeometry(0.009, 0.009, 0.02, 8).translate(0.5, TOP + 0.11, z), GOLD, SHINE); }
  turned([[0.055, TOP], [0.055, TOP + 0.012], [0.01, TOP + 0.03], [0.01, TOP + 0.16]], -0.5, 0.33, GOLD); put(new T.SphereGeometry(0.045, 16, 12).translate(-0.5, TOP + 0.2, 0.33), WARM, LAMP);
  const all = mergeGeometries(parts); parts.forEach(part => part.dispose()); return all;
}

/** How each piece is turned: how wide at which height, in units of a square. */
const FOOT = [[0.36, 0], [0.37, 0.08], [0.3, 0.16], [0.27, 0.2]], SHAPES: Record<string, number[][]> = {
  p: [[0.13, 0.5], [0.22, 0.56], [0.12, 0.6], [0.19, 0.72], [0.18, 0.84], [0, 0.94]],
  r: [[0.2, 0.3], [0.18, 0.72], [0.28, 0.82], [0.28, 1.06], [0.19, 1.06], [0.19, 0.98], [0, 0.98]],
  n: [[0.24, 0.28], [0, 0.3]],
  b: [[0.15, 0.4], [0.13, 0.8], [0.24, 0.87], [0.13, 0.92], [0.2, 1.06], [0.17, 1.22], [0.05, 1.38], [0.07, 1.43], [0, 1.48]],
  q: [[0.18, 0.4], [0.14, 1], [0.27, 1.08], [0.15, 1.14], [0.27, 1.56], [0.17, 1.52], [0.06, 1.64], [0.07, 1.7], [0, 1.74]],
  k: [[0.19, 0.4], [0.16, 1.06], [0.28, 1.14], [0.16, 1.2], [0.25, 1.62], [0.17, 1.72], [0, 1.74]],
};
function men(fine: boolean) {
  return MEN.map(({ kind, black }, i) => {
    const { put, parts } = box(), paint = black ? EBONY : IVORY; put(new T.LatheGeometry([...FOOT, ...SHAPES[kind]].map(([r, y]) => new T.Vector2(r * WIDE, y * WIDE)), fine ? 18 : 10), paint, SHINE);
    if (kind === 'k') { put(block(0, 1.86 * WIDE, 0, 0.07 * WIDE, 0.3 * WIDE, 0.07 * WIDE), paint, SHINE); put(block(0, 1.89 * WIDE, 0, 0.22 * WIDE, 0.07 * WIDE, 0.07 * WIDE), paint, SHINE); }
    if (kind === 'n') {
      const horse = new T.Shape(([[-0.24, 0.24], [0.22, 0.24], [0.16, 0.5], [0.06, 0.66], [0.2, 0.7], [0.33, 0.64], [0.38, 0.76], [0.2, 0.98], [0.1, 1.1], [0.05, 1.24], [-0.03, 1.1], [-0.18, 0.98], [-0.27, 0.72], [-0.28, 0.45]] as const).map(([x, y]) => new T.Vector2(x * WIDE, y * WIDE)));
      put(new T.ExtrudeGeometry(horse, { depth: 0.14 * WIDE, bevelThickness: 0.05 * WIDE, bevelSize: 0.03 * WIDE, bevelSegments: 2, steps: 1 }).translate(0, 0, -0.07 * WIDE).rotateY(black ? Math.PI / 2 : -Math.PI / 2), paint, SHINE);
    }
    const flat = parts.map(part => { const one = part.toNonIndexed(); part.dispose(); return one; }), whole = mergeGeometries(flat); flat.forEach(part => part.dispose());
    whole.setAttribute('man', new T.Float32BufferAttribute(new Float32Array(whole.attributes.position.count).fill(i), 1)); return whole;
  });
}

const FACE = inward(CHESS), TURN = FACE + Math.PI / 2;
const turned = (x: number, z: number, a: number): [number, number] => [Math.cos(a) * x + Math.sin(a) * z, Math.cos(a) * z - Math.sin(a) * x];
const TABLES = [-1, 1].map(side => { const [x, z] = turned(side * APART, 0, FACE); return { x: CHESS.x + x, z: CHESS.z + z, face: TURN }; });
/** What stands still, for the one mesh all stands share. */
export const tables = (fine: boolean) => TABLES.map(at => ({ part: table(fine), at }));

/** After the sellers: white and black at each table, and who they are. */
const SEATS = [{ n: SELLERS + 3, body: 9, man: false, table: 0, black: false }, { n: SELLERS + 4, body: 16, man: true, table: 0, black: true }, { n: SELLERS + 5, body: 21, man: true, table: 1, black: false }, { n: SELLERS + 6, body: 6, man: false, table: 1, black: true }];
/** What they say. The recordings go by the same names, in public/square/acts. */
export const BANTER: Record<string, string> = {
  g1: 'Take your time. I brought soup.', g2: 'I meant to do that.', g3: 'Checkmate. Sorry. Not sorry.', g4: 'Good game. I need a doughnut.',
  n1: 'I had a plan. Then you moved.', n2: 'Bold move. Foolish, but bold.', n3: 'Checkmate. I have waited all year for that.', n4: 'Good game. I blame the cold.',
};
const UP = 4;

export function chess(people: People, light: ReturnType<typeof lights>, time: { value: number }, fine: boolean) {
  for (const { n, body, table, black } of SEATS) { const at = TABLES[table], [x, z] = turned(0, black ? SITS + 0.04 : -SITS - 0.04, at.face); people.cast(n, body, 0, [at.x + x, at.z + z, at.face + (black ? Math.PI : 0)], 1, 0); }
  const spots = { value: Array.from({ length: 64 }, () => new T.Vector4()) }, parts = TABLES.flatMap(({ x, z, face }, i) => men(fine).map(part => {
    const { warm, from } = light.at(x, z, nowhere()), many = part.attributes.position.count, man = part.attributes.man; part.rotateY(face); for (let k = 0; k < many; k++) man.setX(k, man.getX(k) + i * 32);
    part.setAttribute('warm', new T.Float32BufferAttribute(Array.from({ length: many }, () => [warm.r, warm.g, warm.b]).flat(), 3)); part.setAttribute('from', new T.Float32BufferAttribute(Array.from({ length: many }, () => from.toArray()).flat(), 3)); return part;
  }));
  const mesh = new T.Mesh(mergeGeometries(parts), surface(light, time, spots)); parts.forEach(part => part.dispose()); mesh.frustumCulled = false; mesh.visible = false;
  const said = new Map<number, { line: string; at: number }>(), begun = new Map<number, string>(); let was = 0;
  const put = (table: number, i: number, [x, y, z]: Three, fall = 0) => { const at = TABLES[table], [dx, dz] = turned(x, z, at.face); spots.value[table * 32 + i].set(at.x + dx, y, at.z + dz, fall); };
  return {
    mesh,
    step(now: number, play?: Play, eye?: { x: number; z: number }) {
      // Nobody sees a pawn from the far side of the square.
      const s = was = now / 1000; mesh.visible = !!eye && Math.hypot(eye.x - CHESS.x, eye.z - CHESS.z) < 26;
      for (const [i, moves] of GAMES.entries()) {
        const { round, ply, into, over } = playing(i, s), before = states[i][ply], after = over ? states[i][0] : states[i][ply + 1];
        if (mesh.visible) for (const [k, { black }] of MEN.entries()) {
          const from = spot(before[k], black), to = spot(after[k], black), go = over ? T.MathUtils.smootherstep(into, AFTER - SETS + (k % 8) * 0.25, AFTER - SETS + 2.4 + (k % 8) * 0.25) : T.MathUtils.smootherstep(into, LEAVES, LANDS), far = Math.hypot(to[0] - from[0], to[2] - from[2]);
          const gives = over && k === 20 ? T.MathUtils.smoothstep(into, 2, 2.6) * (1 - T.MathUtils.smoothstep(into, AFTER - SETS, AFTER - SETS + 1)) * 1.5 : 0;
          put(i, k, [T.MathUtils.lerp(from[0], to[0], go), T.MathUtils.lerp(from[1], to[1], go) + Math.sin(go * Math.PI) * Math.min(0.14, 0.05 + far * 0.3) * (far > 0.01 ? 1 : 0), T.MathUtils.lerp(from[2], to[2], go)], gives);
        }
        const [white, black] = SEATS.filter(one => one.table === i), plays = ply % 2 ? black : white, waits = plays === white ? black : white;
        const say = (who: typeof white, which: number, key: string, at: number) => { if (begun.get(i) === key) return; begun.set(i, key); const line = `${who.man ? 'n' : 'g'}${which}`, [x, z] = turned(0, who.black ? SITS : -SITS, TABLES[i].face); said.set(who.n, { line, at: s - at }); play?.(line, TABLES[i].x + x, 1.2, TABLES[i].z + z, at); };
        if (over) {
          if (into < 1) say(white, 3, `${round}w`, into); else if (into > 5 && into < 6) say(black, 4, `${round}b`, into - 5);
          for (const one of [white, black]) people.direct(one.n, one.man ? 'ponder' : 'study', s % LONG.ponder, 0.8); continue;
        }
        if (ply % 9 === 4 && into > 1 && into < 2) say(waits, 1 + Math.floor(ply / 9 + round) % 2, `${round}:${ply}`, into - 1);
        people.direct(waits.n, waits.man ? 'ponder' : 'study', s % LONG.ponder, 0.6);
        if (into < OUT) people.direct(plays.n, plays.man ? 'ponder' : 'study', s % LONG.ponder, 0.6);
        else { const [, , f, r] = moves[ply], side = plays.black ? 1 : -1, x = (3.5 - f) * WIDE * -side, z = SITS + 0.04 + (r - 3.5) * WIDE * -side, which = REACHES.reduce((best, one, k) => Math.hypot(one[0] - x, one[1] - z) < Math.hypot(REACHES[best][0] - x, REACHES[best][1] - z) ? k : best, 0); people.direct(plays.n, `${plays.man ? 'reach' : 'shift'}${which}` as 'reach0', Math.min(into - OUT, LONG.reach0 - 0.02), 0.3); }
      }
    },
    is: (n: number) => n >= SEATS[0].n && n <= SEATS[3].n,
    says(n: number) { const one = said.get(n); return one && was >= one.at && was - one.at < UP ? BANTER[one.line] : ''; },
  };
}
