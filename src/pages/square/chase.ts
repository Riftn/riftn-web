import type { Vector3 } from 'three';

/**
 * Follows something that moves, a little behind, and just as far behind whether
 * the last picture took long or not. from and to are where it was and where it
 * is now. Going a share of the way with every picture falls back further the
 * quicker the pictures come, and whoever is walked behind then shakes.
 */
export function chase(at: Vector3, from: Vector3, to: Vector3, quick: number, dt: number) {
  if (dt <= 0) return at;
  const kept = Math.exp(-quick * dt), lag = (1 - kept) / (quick * dt);
  for (const k of ['x', 'y', 'z'] as const) at[k] = to[k] - (to[k] - from[k]) * lag + (at[k] - from[k]) * kept;
  return at;
}
