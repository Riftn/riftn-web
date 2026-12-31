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

export type FloorTap = Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType' | 'timeStamp'>;

/** Allow a thumb a little more room than a mouse for the second tap. */
export function sameFloorTap(first: FloorTap, next: FloorTap) {
  const ms = next.timeStamp - first.timeStamp;
  return first.pointerType === next.pointerType && ms >= 0 && ms <= 360
    && Math.hypot(next.clientX - first.clientX, next.clientY - first.clientY) <= (next.pointerType === 'touch' ? 24 : 12);
}

export const floorSpeed = (distance: number) => Math.min(30, Math.max(2.4, distance * 4.8));

/** A single tap never starts a trip. Manual input drops both the pending tap and any automatic motion. */
export function floorTravel(motion: { ahead: number; aside: number; push: number }) {
  let first: FloorTap | null = null;
  let target: { x: number; z: number; since: number; from: number } | null = null;
  return {
    get target() { return target; },
    tap(event: FloorTap, { x, z }: { x: number; z: number }) {
      if (!first || !sameFloorTap(first, event)) {
        const { clientX, clientY, pointerType, timeStamp } = event;
        first = { clientX, clientY, pointerType, timeStamp };
        return false;
      }
      first = null;
      target = { x, z, since: 0, from: Infinity };
      motion.push = 0;
      return true;
    },
    forgetTap() { first = null; },
    stop() {
      first = null;
      if (target) motion.ahead = motion.aside = motion.push = 0;
      target = null;
    },
  };
}

/** Two fingers this far off their first distance are pinching, not resting. */
const PINCH_SLACK = 8;

/**
 * Fingers on the street, once there are two. Moving them apart gives a positive distance and together a negative one.
 * The finger that stays down after a pinch does nothing, so letting go never jerks the view.
 */
export function pinchTouches() {
  const down = new Map<number, { x: number; y: number }>();
  let spread: number | null = null, walking = false;
  const apart = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  return {
    get on() { return spread !== null; },
    press(id: number, x: number, y: number) {
      if (down.size > 1) return;
      down.set(id, { x, y });
      if (down.size === 2) { spread = apart(); walking = false; }
    },
    move(id: number, x: number, y: number) {
      const touch = down.get(id);
      if (!touch) return 0;
      touch.x = x; touch.y = y;
      if (spread === null || down.size < 2) return 0;
      const now = apart(), by = now - spread;
      if (!walking && Math.abs(by) < PINCH_SLACK) return 0;
      walking = true;
      spread = now;
      return by;
    },
    lift(id: number) {
      down.delete(id);
      if (!down.size) spread = null;
    },
  };
}
