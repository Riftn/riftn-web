import { lawn, out, type Seat } from './ground';
import type { Lamp } from './light';
import { Color } from 'three';

/**
 * Where people can be besides the square itself: on the steps of the Town Hall,
 * on the terraces over its wings, and in its rooms. The rooms lie on a part of
 * the map south of the square where nobody can walk, so the server needs no
 * second kind of place. In their own space, as tools/square-world/rooms.py built
 * them, you come in at z = 0 and walk towards -z.
 */
export type Zone = 'square' | 'steps' | 'terrace' | 'rooms';
export const zone = (x: number, z: number): Zone => indoors(z) ? 'rooms' : z < -58.5 ? 'terrace' : out(x, z) > 1 && z < -43 ? 'steps' : 'square';
/** Whether that is in the rooms. Between them and the edge of the square is a strip where only the camera gets. */
export const indoors = (z: number) => z > 31;

/** Where the doors are on the map, and the middle of the hall behind them. */
export const PLACE = { x: 27.06, z: 49 };
type Spot = [x: number, z: number];
/** From the rooms to the map and back. Everything turns a quarter on the way. */
export const onMap = (x: number, z: number): Spot => [PLACE.x + z, PLACE.z - x];
export const inRooms = (x: number, z: number): Spot => [PLACE.z - z, x - PLACE.x];
export const QUARTER = Math.PI / 2;

// The same numbers as in rooms.py.
const SIDE = 7.5, END = -24, LAND = 2.72, FOOT = -14.9, TOP = FOOT - 16 * 0.36, ROWS = [-1.9, -5.5, -9.1, -12.7], DOORS = [-3.7, -10.9];
const HEART = END - 1 - Math.sqrt(14.2 ** 2 - 2.6 ** 2), TIERS = 5, INNER = 6.2, OUT = 11.4, SPAN = 2.18, WAYS = [-1.1, 0, 1.1], STAGE = HEART - 8.1, TIER = (OUT - INNER) / TIERS, RISE = LAND / TIERS;
const ROOM = (SIDE + 0.32 + 14.1) / 2, FLIGHT = -13.6;
/** The wings have their roofs here. */
export const ROOF = 9.82;
/** The foot of the front steps, how deep each is, and the porch at the top of them. */
const FRONT = -45.82, TREAD = 0.37, PORCH = 2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (x: number, z: number) => ({ r: Math.hypot(x, z - HEART), a: Math.atan2(x, z - HEART) });
/** Which way through the seats somebody is on, if any. */
const way = (r: number, a: number, wide: number) => WAYS.some(one => Math.abs(a - one) * r < wide);

/** How high the floor is in the rooms. smooth: as a slope, for the camera. */
export function floor(x: number, z: number, smooth = false) {
  if (z > FOOT && Math.abs(x) > SIDE + 0.3) return clamp((FLIGHT - 0.25 - z) / 0.3 * 0.17 + 0.1, 0, 1.36);
  if (z > FOOT) return 0;
  if (z > END - 0.9) return Math.abs(x) < 2.9 ? clamp((FOOT - z) / 0.36 * 0.17 + 0.1, 0, LAND) : z < TOP ? LAND : 0;
  const { r, a } = round(x, z); if (Math.abs(a) > SPAN || r < INNER - 0.4) return 0; if (r >= OUT) return LAND;
  return smooth || way(r, a, 0.6) ? clamp((r - INNER + 0.4) / TIER * RISE, 0, LAND) : clamp(Math.floor((r - INNER) / TIER + 1), 0, TIERS) * RISE;
}

/** How high somebody stands, wherever they are. */
export function footing(x: number, z: number) {
  const where = zone(x, z);
  return where === 'rooms' ? floor(...inRooms(x, z)) : where === 'terrace' ? ROOF : where === 'steps' && z < FRONT + 0.1 ? clamp((FRONT - z) / TREAD * PORCH / 14 + 0.1, 0.1, PORCH) : lawn(x, z);
}

// What stands in the way: round things as [x, z, room], and square ones as [west, east, north, south].
const POSTS: number[][] = [-1, 1].flatMap(s => [
  ...ROWS.map(z => [s * 4.1, z, 0.78]), [s * 4.1, -0.15, 0.65], [s * 4.1, -16.3, 0.65], [s * 2.8, FOOT + 0.28, 0.55], ...[-0.75, -5.5, -9.1, -13.4].map(z => [s * 6.95, z, 0.5]),
  [s * 13.6, -13, 0.6],
]);
POSTS.push([-13.6, -1.6, 0.6], [SIDE + 0.92, -13, 0.5], [0, STAGE, 4.5]);
for (let i = 0; i < 18; i++) { const a = (i + 0.5) / 18 * Math.PI * 2; if (Math.abs(Math.PI - a) >= 0.62) POSTS.push([Math.sin(a) * 12.95, HEART + Math.cos(a) * 12.95, 0.66]); }
const SOFAS = [[ROOM + 1.85, -7.3, -Math.PI / 2, 4], [ROOM + 0.1, -4.75, Math.PI, 3], [ROOM + 0.1, -9.85, 0, 3]];
export const SET = { x: ROOM + 1, z: -1.35 };
const BLOCKS: number[][] = [
  ...[-4.6, -9.9].map(z => [-ROOM - 1.5, -ROOM + 1.3, z - 1.45, z + 1.45]), [-SIDE - 1, -SIDE, -9.3, -5.3],
  [SIDE, SIDE + 1.15, -8.75, -5.85], [ROOM + 1.2, 14.2, -9, -5.6], [ROOM - 1.2, ROOM + 1.4, -5.3, -4.15], [ROOM - 1.2, ROOM + 1.4, -10.45, -9.3], [ROOM - 0.5, ROOM + 0.7, -8.1, -6.5], [SET.x - 0.95, SET.x + 0.95, -2, -1],
];

/** Whether there is a room there at all, with half a step to the walls or none. Furniture does not count. */
export function open(x: number, z: number, wall = 0) {
  const side = Math.abs(x);
  if (z > END - 1.6) {
    if (side < SIDE - wall && z < -wall && z > FOOT - 5.4 || side < SIDE - wall && z > END + wall && z < TOP - (wall && side > 2.5 ? 0.35 : 0) || side < 2.9 - wall && z < FOOT + 1 && z > TOP - 1) return true;
    if (side < 1.45 - wall && z > -1 && z < 0.5) return true;
    if (side < 2.45 - wall && z < END + 1) return true;
    if (side > SIDE + 0.32 + wall && side < 14.1 - wall && z < -1 - wall && z > FLIGHT + wall) return true;
    if (side > SIDE - 0.7 && side < SIDE + 1.1 && DOORS.some(door => Math.abs(z - door) < 0.95 - wall)) return true;
    if (Math.abs(side - ROOM) < 0.85 - wall * 0.7 && z > FLIGHT - 2.4 && z < FLIGHT + 1) return true;
  }
  const { r, a } = round(x, z); return r < (Math.abs(a) > Math.PI - 0.95 ? 13.5 : 14.2) - wall && (wall ? z < END - 0.6 : z < END - 0.9);
}

/** Whether somebody can stand there. */
export function free(x: number, z: number) {
  if (!open(x, z, 0.36) || POSTS.some(([px, pz, room]) => Math.hypot(px - x, pz - z) < room) || BLOCKS.some(([west, east, north, south]) => x > west && x < east && z > north && z < south)) return false;
  if (z > END - 1) return true;
  const { r, a } = round(x, z), off = Math.abs(a);
  if (off < SPAN) return r < INNER - 0.25 || r > OUT + 0.28 && (off < SPAN - 0.03) || way(r, a, 0.34);
  // Beside the seats, where they end over the floor.
  return r < INNER - 0.25 || (off - SPAN) * r > 0.35;
}

/** Only the final sitting motion may enter a seat. Keep the route out clear too. */
export function reachableSeat(x: number, z: number, seat: Seat) {
  if (!indoors(z) || !indoors(seat.z)) return false;
  const dx = x - seat.x, dz = z - seat.z, distance = Math.hypot(dx, dz);
  if (distance > 1.65 || !stands(x, z) || Math.abs(footing(x, z) - footing(seat.x, seat.z)) > 0.8) return false;
  const [rx, rz] = inRooms(seat.x, seat.z);
  // A table chair faces the tabletop. Approach it from behind or along the row.
  const forward = dx * Math.sin(seat.face) + dz * Math.cos(seat.face);
  if (rx < -SIDE ? forward > 0.1 : rz > END && forward < -0.1) return false;
  for (let d = 0.08; d < distance; d += 0.08) {
    const at = inRooms(seat.x + dx * d / distance, seat.z + dz * d / distance);
    if (!open(...at, 0.2) || d > 0.8 && !free(...at)) return false;
  }
  return true;
}

/** Whether somebody can stand there, outside. */
const roams = (x: number, z: number) => {
  const where = zone(x, z), side = Math.abs(x);
  if (where === 'terrace') return side > 15.55 && side < 24.9 && z > -63.4 && z < -59.55;
  if (where === 'steps') return side < 10.1 && (z > -56.05 || side < 1.1 && z > -57.1) && ![1.8, 4.95, 8.1].some(post => Math.hypot(side - post, z + 52.75) < 0.95);
  return out(x, z) <= 0.985 || side < 9.9 && z < -43;
};
/** Whether a place on the map is one of those. */
export const stands = (x: number, z: number) => indoors(z) ? free(...inRooms(x, z)) : roams(x, z);

const SLIDES = [0.3, 0.6, 0.9, 1.15, 1.35].flatMap(turn => [turn, -turn]);
/** Where a step ends. What stands in the way is walked along rather than into. */
export function slide(fromX: number, fromZ: number, x: number, z: number, may = stands): Spot {
  const steps = Math.ceil(Math.hypot(x - fromX, z - fromZ) / 0.12);
  if (steps > 1) {
    const dx = (x - fromX) / steps, dz = (z - fromZ) / steps;
    let at: Spot = [fromX, fromZ];
    for (let i = 0; i < steps; i++) at = slideStep(...at, at[0] + dx, at[1] + dz, may);
    return at;
  }
  return slideStep(fromX, fromZ, x, z, may);
}

function slideStep(fromX: number, fromZ: number, x: number, z: number, may: typeof stands): Spot {
  if (may(x, z)) return [x, z];
  const dx = x - fromX, dz = z - fromZ;
  for (const turn of SLIDES) {
    const c = Math.cos(turn), s = Math.sin(turn), to: Spot = [fromX + (dx * c - dz * s) * c, fromZ + (dx * s + dz * c) * c];
    if (may(...to)) return to;
  }
  return [fromX, fromZ];
}

/** A doorway: who steps there comes out at `to`, having turned by `turn`. */
export type Door = { to: Spot; turn: number };
/** The door somebody has just walked into, if they have. */
export function doorway(x: number, z: number): Door | null {
  const where = zone(x, z);
  if (where === 'steps') return z < -56.45 && Math.abs(x) < 1.3 ? { to: onMap(x * 0.8, -1), turn: QUARTER } : null;
  if (where === 'terrace') return Math.abs(x) < 15.8 && Math.abs(z + 61.4) < 0.75 ? { to: onMap(Math.sign(x) * ROOM, FLIGHT + 0.75), turn: x > 0 ? Math.PI : 0 } : null;
  if (where !== 'rooms') return null;
  const [rx, rz] = inRooms(x, z);
  if (rz > 0.1) return { to: [rx * 0.8, -55.5], turn: -QUARTER };
  return Math.abs(rx) > SIDE + 0.4 && rz < FLIGHT - 1 && rz > FLIGHT - 3 ? { to: [Math.sign(rx) * 16.9, -61.4], turn: rx > 0 ? -Math.PI : 0 } : null;
}

/** How far from somebody towards the camera there is room, from nought to one. */
export function room(x: number, z: number, toX: number, toZ: number) {
  const [ax, az] = inRooms(x, z), [bx, bz] = inRooms(toX, toZ), steps = 24;
  // Somebody in the hall who is not at a side door keeps the camera in the hall: from inside the doorway the wall would be seen from behind, which is not there.
  const hall = Math.abs(ax) < SIDE && az > END && !DOORS.some(door => Math.abs(az - door) < 1);
  for (let i = 1; i <= steps; i++) { const cx = ax + (bx - ax) * i / steps, cz = az + (bz - az) * i / steps; if (!open(cx, cz, 0.25) || hall && cz > END && Math.abs(cx) > SIDE - 0.25) return (i - 1) / steps; }
  return 1;
}

/** The nearest place to `to` that is on this side of the walls of the room somebody is in. Close to a wall the camera would otherwise hang behind it. */
export function keepIn(x: number, z: number, toX: number, toZ: number): Spot {
  const [ax, az] = inRooms(x, z), side = Math.abs(ax), door = (at: number) => DOORS.some(one => Math.abs(at - one) < 0.7); let [bx, bz] = inRooms(toX, toZ);
  if (az < END - 1.2) {
    const { r, a } = round(bx, bz), most = Math.abs(a) > Math.PI - 0.95 ? 13.1 : 13.9;
    if (r > most && (Math.abs(bx) > 2.2 || bz < END - 2)) { bx *= most / r; bz = HEART + (bz - HEART) * most / r; }
  } else if (side < SIDE) {
    if (bz > END && !(door(az) && door(bz))) bx = Math.min(SIDE - 0.25, Math.max(0.25 - SIDE, bx));
    if (Math.abs(bx) > 1.2) bz = Math.min(bz, -0.25);
  } else if (!door(az) || side > SIDE + 1) {
    const way = Math.sign(ax), off = bx * way; if (!door(bz)) bx = way * Math.min(13.85, Math.max(SIDE + 0.57, off)); else bx = way * Math.min(13.85, off);
    bz = Math.min(bz, -1.25); if (Math.abs(Math.abs(bx) - ROOM) > 0.6) bz = Math.max(bz, FLIGHT + 0.25);
  }
  // In the doorways, where it is narrow: as far as there is room.
  for (let k = 1; k >= 0; k -= 0.1) { const cx = ax + (bx - ax) * k, cz = az + (bz - az) * k; if (open(cx, cz, 0.05)) return onMap(cx, cz); }
  return [x, z];
}

/** How high the camera can go there. */
export function ceiling(x: number, z: number) {
  const [rx, rz] = inRooms(x, z), side = Math.abs(rx);
  if (rz < END - 1.6) return 10.5;
  if (rz < END + 0.7) return LAND + 3;
  return side > SIDE - 0.5 ? (rz < FLIGHT + 0.5 ? 3.9 : 3.7) : side > 3.5 ? 5.9 : 8.6;
}

/** Somewhere to sit inside. The server lets people be there, so the spot that stands for it is the seat itself. */
export function benches(): Seat[] {
  const seat = (x: number, z: number, face: number): Seat => { const [mx, mz] = onMap(x, z), turn = face + QUARTER; return { x: mx, z: mz, face: Math.atan2(Math.sin(turn), Math.cos(turn)), spot: [mx, mz] }; }, all: Seat[] = [];
  for (let i = 0; i < TIERS; i++) {
    const r0 = INNER + i * TIER, r = r0 + 0.2, edges = [-SPAN + 0.03, ...WAYS.flatMap(one => [one - 0.62 / (r0 + 0.5), one + 0.62 / (r0 + 0.5)]), SPAN - 0.03];
    for (let k = 0; k < edges.length; k += 2) {
      const wide = edges[k + 1] - edges[k], many = Math.floor(wide * (r + 0.4) / 0.8);
      for (let j = 0; j < many; j++) { const a = edges[k] + wide * (j + 0.5) / many; all.push(seat(Math.sin(a) * r, HEART + Math.cos(a) * r, a + Math.PI)); }
    }
  }
  for (const [x, z, turn, many] of SOFAS) for (let i = 0; i < many; i++) { const off = ((i + 0.5) / many - 0.5) * (many === 4 ? 2.9 : 2.1); all.push(seat(x + Math.cos(turn) * off + Math.sin(turn) * 0.36, z - Math.sin(turn) * off + Math.cos(turn) * 0.36, turn)); }
  for (const z of [-4.6, -9.9]) for (const side of [-1, 1]) for (const off of [-0.75, 0, 0.75]) all.push(seat(-ROOM - 0.1 + side * 0.74, z + off, -side * QUARTER));
  return all;
}

/** The lamps in there, as far as they light the people. */
export function lit(): Lamp[] {
  const warm = new Color(1, 0.66, 0.38), lamp = (x: number, y: number, z: number, power: number, reach: number): Lamp => { const [mx, mz] = onMap(x, z); return { x: mx, y, z: mz, color: warm.clone().multiplyScalar(power), reach }; };
  return [
    lamp(0, 6.5, -5.5, 1.5, 5), lamp(0, 6.5, -12, 1.5, 5), lamp(0, 7, -20, 1.4, 5), ...[-1, 1].flatMap(s => [lamp(s * 6, 4.6, -3, 0.9, 3), lamp(s * 6, 4.6, -10, 0.9, 3)]),
    ...[-2.2, -1.1, 0, 1.1, 2.2].map(a => lamp(Math.sin(a) * 10, 8.6, HEART + Math.cos(a) * 10, 1.35, 6)), lamp(0, 9, HEART - 2, 1.2, 7),
    ...[-1, 1].flatMap(s => [-3.9, -7.3, -10.7].map(z => lamp(s * ROOM, 3.3, z, 1.1, 3))),
  ];
}

/** Where a look ends on a board with what people have asked for: the great screen, the one in the Build Room, or the one over the fire in the Lounge. Or nowhere. */
export function onBoard(eye: { x: number; y: number; z: number }, way: { x: number; y: number; z: number }) {
  if (!indoors(eye.z)) return false;
  const [x, z] = inRooms(eye.x, eye.z), dx = -way.z, dz = way.x, flat = Math.hypot(dx, dz) || 1e-6;
  if (z < END - 1) {
    const r = 13.08, ox = x, oz = z - HEART, b = (ox * dx + oz * dz) / flat, root = b * b - (ox * ox + oz * oz - r * r); if (root < 0) return false;
    const t = (-b + Math.sqrt(root)) / flat, high = eye.y + way.y * t; return Math.abs(Math.atan2(ox + dx * t, -(oz + dz * t))) < 0.632 && high > 2.6 && high < 7.5;
  }
  // The picture over the fire in the Lounge.
  if (x > SIDE) { const t = (SIDE + 0.42 - x) / dx, high = eye.y + way.y * t; return t > 0 && Math.abs(z + dz * t + 7.3) < 0.95 && high > 1.65 && high < 3.35; }
  const t = (-13.95 - x) / dx, high = eye.y + way.y * t; return x < -SIDE && t > 0 && Math.abs(z + dz * t + 7.3) < 2 && high > 1.15 && high < 3.45;
}
/** Whether somebody stands in the Build Room, or right before the board in it. */
export const building = (x: number, z: number) => { if (!indoors(z)) return false; const [rx, rz] = inRooms(x, z); return rx < -SIDE - 0.3 && rz > FLIGHT - 0.5; };
/** And whether in the chamber. */
export const seatedRoom = (x: number, z: number) => indoors(z) && inRooms(x, z)[1] < END - 0.5;
