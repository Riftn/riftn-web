import { Vector3, type Camera } from 'three';
import type { Corner } from './wire';

const low = new Vector3(), high = new Vector3();
/** Half as wide as a finger needs, however far away the microphone is. */
const FINGER = 24;

/**
 * The corner whose microphone is at a point on the screen, or -1. From the foot
 * of the microphone up to its sign counts, and where two overlap it is the one
 * that was aimed at best.
 */
export function pointed(x: number, y: number, across: number, down: number, camera: Camera, corners: Corner[], free: (corner: number) => boolean) {
  let best = -1, least = 1;
  corners.forEach((corner, i) => {
    if (!free(i)) return;
    low.set(corner.x, 1.5 * corner.s, corner.z).project(camera); high.set(corner.x, 5.6 * corner.s, corner.z).project(camera);
    if (Math.abs(low.z) > 1 || Math.abs(high.z) > 1) return; // behind you
    const ax = (low.x + 1) / 2 * across, ay = (1 - low.y) / 2 * down, bx = (high.x + 1) / 2 * across - ax, by = (1 - high.y) / 2 * down - ay, tall = Math.hypot(bx, by);
    const along = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / (tall * tall || 1))), off = Math.hypot(x - ax - along * bx, y - ay - along * by) / Math.max(FINGER, tall * 0.28);
    if (off < least) { least = off; best = i; }
  });
  return best;
}
