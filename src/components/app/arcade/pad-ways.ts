import type { Way } from './street/world';

export const SIDES = ['on', 'right', 'back', 'left'] as const;

/** Which ways a thumb is pressing, from the middle of the pad: one, or two between them. */
export function waysAt(x: number, y: number, dead: number): Way[] {
  if (Math.hypot(x, y) < dead) return [];
  const eighth = Math.round(Math.atan2(x, -y) / (Math.PI / 4) + 8) % 8, near = SIDES[Math.floor(eighth / 2)];
  return eighth % 2 ? [near, SIDES[(Math.floor(eighth / 2) + 1) % 4]] : [near];
}

/** A radial dead zone keeps a resting thumb still. Diagonals have the same maximum speed as straight turns. */
export function lookAt(x: number, y: number, radius: number): [number, number] {
  const distance = Math.hypot(x, y), dead = radius * .14;
  if (radius <= 0 || distance <= dead) return [0, 0];
  const rate = Math.min(1, (distance - dead) / (radius - dead));
  return [x * rate / distance, y * rate / distance];
}
