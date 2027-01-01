import type { Corner } from './wire';

/** The walkable ground is an ellipse around (0, z). The server holds everyone to the same one. */
export const ground = { z: -11, rx: 42, rz: 34 };
/** How close to a corner you have to be to see its host move and hear them well. */
export const REACH = 17;

/** Where the radio stand is, at the edge so that the middle stays open, and how much room it takes. */
export const STAND = { x: -30, z: 0.8, room: 3 };
/** Where the busker sings: at the back on the other side, more than fifty metres from the radio, so that nobody hears both well. */
export const BUSKER = { x: 24, z: -36, room: 1.6 };

/** Where the street performers are, and how much room each of them takes. Everybody has seventeen metres or more to the next one. The two without a voice stand nearest to the stages, and the fortune teller has her tent at the edge. */
export const ACTS = { magician: { x: 33, z: -3.5, room: 2.5 }, statue: { x: 11.5, z: -17.5, room: 1.15 }, mime: { x: -11, z: -12.5, room: 1.3 }, crier: { x: 4.5, z: -36.5, room: 1.2 }, juggler: { x: -23.5, z: -36, room: 1.7 }, teller: { x: -39.28, z: -16.67, room: 1.6, face: 1.47 } };
export type Act = keyof typeof ACTS;
/** Where the dancers dance: to the left of the way in. */
export const FLOOR = { x: -12, z: 11.5, room: 3 };
/** And the other crew, across from them. */
export const REVUE = { x: 11, z: -0.4, room: 3 };
/** Where the food stalls stand, with their backs to the kerb and the counter to the square. */
export const STALLS = { cocoa: { x: 22.83, z: 15.49, room: 1.6 }, chestnuts: { x: -27.64, z: 12.29, room: 1.6 }, doughnuts: { x: 38.97, z: -17.93, room: 1.6 } };
export type Stall = keyof typeof STALLS;
/** Two tables with a game of chess on each, near the Town Hall. */
export const CHESS = { x: -9, z: -36.5, room: 2.6 };
/** Where scooters stand for anybody to take: in front of you on the left as you come in, and by the Town Hall. */
export const DOCKS = [{ x: -9.5, z: 0.5, room: 2.1 }, { x: 14.5, z: -37, room: 2.1 }];
/** Straight in from the edge of the square. */
export const inward = ({ x, z }: { x: number; z: number }) => Math.atan2(-x / ground.rx ** 2, (ground.z - z) / ground.rz ** 2);
/** The wishing fountain in the middle of the square. Its room ends a step from the rim. */
export const FOUNTAIN = { x: -1, z: -18.5, room: 6 };
/** Sixteen spokes run from the middle of the square to its edge, the first of them a touch past straight ahead. This is where they cross a ring so far out, and which way is back in. The way to the stairs is left open. */
export const spokes = (far: number) => Array.from({ length: 16 }, (_, i) => i / 16 * Math.PI * 2 + 0.02).map((a): [number, number, number] => [Math.sin(a) * ground.rx * far, ground.z + Math.cos(a) * ground.rz * far, a + Math.PI]).filter(([x, z]) => Math.abs(x) > 20 || z > -38);
/** The benches stand just inside the kerb, one on every spoke that has nothing else on it. */
export const BENCHES = spokes(0.97).filter(([x, z]) => [STAND, BUSKER, ...Object.values(ACTS), FLOOR, ...Object.values(STALLS)].every(one => Math.hypot(one.x - x, one.z - z) > one.room + 2.2));
/** What is round, and is walked round. */
const ROUND = [STAND, BUSKER, FOUNTAIN, ...Object.values(ACTS), FLOOR, REVUE, ...Object.values(STALLS), CHESS, ...DOCKS];
/** Everything that people walk round, besides the stages. */
export const SOLID = [...ROUND, ...BENCHES.map(([x, z]) => ({ x, z, room: 1.3 }))];
/** Half as long as a bench and a bit, and how far in front of it your knees are when you walk up to it. */
const LONG = 1.35, FRONT = 0.9;

/** The way a corner faces: the middle of the square, where people come in, unless it says otherwise. */
export const heading = ({ x, z, face }: { x: number; z: number; face?: number }) => face ?? Math.atan2(2.5 - x, 13 - z);

/** Where a step ends once the stages and the edge of the square have had their say. */
export function settle(x: number, z: number, corners: Corner[]): [number, number] {
  for (const corner of corners) {
    const dx = x - corner.x, dz = z - corner.z, away = Math.hypot(dx, dz) || 0.001, clear = 3.5 * corner.s;
    if (away < clear) { x = corner.x + dx / away * clear; z = corner.z + dz / away * clear; }
  }
  for (const { x: ax, z: az, room } of ROUND) {
    const sx = x - ax, sz = z - az, beside = Math.hypot(sx, sz) || 0.001;
    if (beside < room) { x = ax + sx / beside * room; z = az + sz / beside * room; }
  }
  // A bench stops whoever walks up to it, and there is no way behind it.
  for (const [bx, bz, turn] of BENCHES) {
    const s = Math.sin(turn), c = Math.cos(turn), dx = x - bx, dz = z - bz, along = dx * c - dz * s, ahead = dx * s + dz * c, side = LONG - Math.abs(along), front = FRONT - ahead;
    if (side <= 0 || front <= 0) continue;
    if (side < front) { const push = Math.sign(along) * side; x += c * push; z -= s * push; } else { x += s * front; z += c * front; }
  }
  const over = out(x, z) / 0.985;
  return over > 1 ? [x / over, ground.z + (z - ground.z) / over] : [x, z];
}

/** How far out a place is: 1 on the rim. */
export const out = (x: number, z: number) => Math.hypot(x / ground.rx, (z - ground.z) / ground.rz);
/** The lawn lies a kerb higher than the stones. */
export const lawn = (x: number, z: number) => 0.16 * Math.min(1, Math.max(0, (out(x, z) - 1.005) / 0.025));

const smooth = (a: number, b: number, t: number) => { const q = Math.min(1, Math.max(0, (t - a) / (b - a))); return q * q * (3 - 2 * q); };
/** How high the grass lies, as tools/square-world/grounds.py laid it. */
export const hill = (x: number, z: number) => { const far = out(x, z); return 0.16 + 1.5 * smooth(1.1, 1.9, far) + (0.28 * Math.sin(x * 0.21 + 1) * Math.sin(z * 0.17) + 0.16 * Math.sin(x * 0.47 + z * 0.39)) * smooth(1.08, 1.4, far); };

/** How high the ground is as it is drawn. It is laid in large pieces, which cut off the tops and fill the hollows. */
export const drawn = ({ points, index }: { points: number[]; index: number[] }) => (x: number, z: number) => {
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], ax = points[a] - points[c], az = points[a + 2] - points[c + 2], bx = points[b] - points[c], bz = points[b + 2] - points[c + 2], px = x - points[c], pz = z - points[c + 2];
    const whole = ax * bz - bx * az, u = (px * bz - bx * pz) / whole, v = (ax * pz - px * az) / whole;
    if (u >= 0 && v >= 0 && u + v <= 1) return u * points[a + 1] + v * points[b + 1] + (1 - u - v) * points[c + 1];
  }
  return hill(x, z);
};

/** Somewhere to sit: where your feet are, which way you look, and the spot on the stones that stands for it. */
export type Seat = { x: number; z: number; face: number; spot: [number, number] };
/**
 * Three places on every bench. Nobody can walk where a bench is, so whoever sits
 * there is sent as standing on one exact spot in front of it, looking one exact way.
 */
export const seats = (benches: number[][], corners: Corner[]): Seat[] => benches.flatMap(([bx, bz, turn]) => [-0.74, 0, 0.74].map(side => {
  const at = (off: number): [number, number] => [bx + Math.sin(turn) * off + Math.cos(turn) * side, bz + Math.cos(turn) * off - Math.sin(turn) * side], [x, z] = at(0.3);
  return { x, z, face: turn, spot: at(1.5) };
})).filter(({ spot }) => corners.every(({ x, z, s }) => Math.hypot(x - spot[0], z - spot[1]) > 3.6 * s));
/** The seat a spot stands for, give or take what is lost on the way here. */
export const seated = (all: Seat[], x: number, z: number, face: number) =>
  all.find(({ spot, face: way }) => Math.abs(spot[0] - x) < 0.03 && Math.abs(spot[1] - z) < 0.03 && Math.abs(Math.sin((way - face) / 2)) < 0.02) ?? null;

/** Whether a place is on the side of a seat that people sit down from. */
export const facingUs = ({ x, z, face }: Seat, atX: number, atZ: number) => (atX - x) * Math.sin(face) + (atZ - z) * Math.cos(face) > -0.3;
/**
 * The nearest seat to somebody who walks up to one, or who stopped in front of
 * it. Walking along a row is not walking up to it, and neither is coming down
 * the steps beside it.
 */
export function beckons(all: Seat[], x: number, z: number, room: number, may: (seat: Seat) => boolean, way?: { x: number; z: number }) {
  let best: Seat | null = null, least = room;
  for (const one of all) {
    const dx = one.x - x, dz = one.z - z, away = Math.hypot(dx, dz);
    if (away >= least || !facingUs(one, x, z) || way && (way.x * Math.sin(one.face) + way.z * Math.cos(one.face) > -0.35 || way.x * dx + way.z * dz < 0.35 * away) || !may(one)) continue;
    best = one; least = away;
  }
  return best;
}

/** The corner nearest to a place, and how far it is. */
export function nearest(x: number, z: number, corners: Corner[], may = (_: Corner) => true) {
  let index = -1, away = Infinity;
  corners.forEach((corner, i) => {
    const distance = Math.hypot(corner.x - x, corner.z - z);
    if (distance < away && may(corner)) { away = distance; index = i; }
  });
  return { index, away };
}

/** How loud a host is from a distance: full up close, gone by the edge of the corner's reach. */
export const loudness = (away: number, size = 1) => Math.min(1, Math.max(0, 1 - (away - 7 * size) / (REACH + 3 - 7 * size)));

/** Who sits or lies on the ground is sent as walking (1) or running (2) without getting anywhere, on a spot of a half metre grid. Nobody else stands like that. */
export type Rest = 0 | 1 | 2;
export const restful = (x: number, z: number): [number, number] => [Math.round(x * 2) / 2, Math.round(z * 2) / 2];
export const resting = (x: number, z: number, move: number, from?: { x: number; z: number }): Rest => { const [ex, ez] = restful(x, z); return (move === 1 || move === 2) && (!from || from.x === x && from.z === z) && Math.abs(ex - x) < 0.02 && Math.abs(ez - z) < 0.02 ? move : 0; };
