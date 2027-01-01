import { Vector3, type PerspectiveCamera } from 'three';

/** Half as wide as a finger needs, in pixels. Somebody far off is never harder to hit than this. */
const FINGER = 22;
/** How far round somebody counts as them, in metres. */
const WIDE = 0.42;
/** From how far you can tap somebody: as far as their name can be read. */
export const HAIL = 17.5;
type Body = { n: number; x: number; z: number; /** The top of their head. */ high: number };
const way = new Vector3();

/** Whoever is at a point on the screen and how far from the camera they are, or null. The nearest, where two stand behind each other. */
export function hailed(x: number, y: number, across: number, down: number, camera: PerspectiveCamera, bodies: Iterable<Body>): { n: number; far: number } | null {
  const { x: ex, y: ey, z: ez } = camera.position, pixel = 2 * Math.tan(camera.fov * Math.PI / 360) / down;
  way.set(x / across * 2 - 1, 1 - y / down * 2, 0.5).unproject(camera).sub(camera.position).normalize();
  const { x: dx, y: dy, z: dz } = way, flat = dx * dx + dz * dz; let best: { n: number; far: number } | null = null;
  for (const { n, x: cx, z: cz, high } of bodies) {
    const ox = ex - cx, oz = ez - cz, far = Math.hypot(ox, oz), r = Math.max(WIDE, FINGER * pixel * far); if (far <= r || far > HAIL) continue;
    const b = ox * dx + oz * dz; if (b > 0 || b * b < flat * (far * far - r * r)) continue;
    // Where the finger points, at the place they stand.
    const at = ey - dy * b / flat, spare = Math.max(0, FINGER * pixel * far - high / 2);
    if (at > -0.1 - spare && at < high + spare && (!best || far < best.far)) best = { n, far };
  }
  return best;
}
