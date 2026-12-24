import type { Corner } from './wire';

/** The walkable ground is an ellipse around (0, z). The server holds everyone to the same one. */
export const ground = { z: -15, rx: 35, rz: 30 };
/** How close to a corner you have to be to see its host move and hear them well. */
export const REACH = 17;

/** The way a corner faces: the middle of the square, where people come in. */
export const heading = ({ x, z }: { x: number; z: number }) => Math.atan2(2.5 - x, 13 - z);

/** Where a step ends once the stages and the edge of the square have had their say. */
export function settle(x: number, z: number, corners: Corner[]): [number, number] {
  for (const corner of corners) {
    const dx = x - corner.x, dz = z - corner.z, away = Math.hypot(dx, dz) || 0.001, clear = 3.5 * corner.s;
    if (away < clear) { x = corner.x + dx / away * clear; z = corner.z + dz / away * clear; }
  }
  const out = Math.hypot(x / ground.rx, (z - ground.z) / ground.rz) / 0.985;
  return out > 1 ? [x / out, ground.z + (z - ground.z) / out] : [x, z];
}

/** The corner nearest to a place, and how far it is. */
export function nearest(x: number, z: number, corners: Corner[]) {
  let index = -1, away = Infinity;
  corners.forEach((corner, i) => {
    const distance = Math.hypot(corner.x - x, corner.z - z);
    if (distance < away) { away = distance; index = i; }
  });
  return { index, away };
}

/** How loud a host is from a distance: full up close, gone by the edge of the corner's reach. */
export const loudness = (away: number, size = 1) => Math.min(1, Math.max(0, 1 - (away - 7 * size) / (REACH + 3 - 7 * size)));
