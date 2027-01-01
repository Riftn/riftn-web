import { DOCKS } from './ground';

/** Somebody on a scooter is sent as this, moving or not. Nought to two are standing, walking and running. */
export const RIDING = 3;
/** Metres a second: flat out, and backwards on one foot. */
export const TOP = 7, BACK = 1.1;
/** How fast it gets going, rolls to a stop on its own, and stops when you pull back. */
const PULL = 4.2, ROLL = 4.5, BRAKE = 10;
/** How far it leans into a bend, and how far the bar turns with it, in radians. */
export const LEAN = 0.3, STEER = 0.24;
/** How high the deck is, how high and how far ahead the bar, and how far out the hands go on it. The body of a rider is put to these. */
export const DECK = 0.165, BAR = { y: 1.03, z: 0.37, x: 0.21 };

export const around = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** How far somebody leans, from -1 to the right to 1 to the left: the quicker they go and the tighter they turn, the more. `turning` is in radians a second. */
export const leaning = (speed: number, turning: number) => clamp(speed * turning / 9, -1, 1);

/**
 * How a scooter goes. Pushing ahead or to a side points it there, as seen by
 * the camera, in a bend that is wider the quicker it is. Pulling back brakes,
 * and backs up once it stands.
 */
export function wheels() {
  let speed = 0, still = 0;
  return {
    get speed() { return speed; },
    stop() { speed = 0; still = 0; },
    /** It ran into something, or along it, and got only this far. */
    held(went: number) { if (speed > 0) speed = Math.min(speed, Math.max(0, went) + 0.4); else speed = Math.max(speed, Math.min(0, went)); },
    /** One step. `yaw` is the way the camera looks. Tells which way the scooter points now. */
    step(ahead: number, side: number, yaw: number, face: number, dt: number) {
      const push = Math.min(1, Math.hypot(ahead, side));
      if (push < 0.12) { still = 0; speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - ROLL * dt); return face; }
      if (ahead < 0 && -ahead > Math.abs(side) * 0.6) {
        if (speed > 0) { speed = Math.max(0, speed - BRAKE * dt); still = 0; } else if ((still += dt) > 0.25) speed = Math.max(-BACK, speed - 3 * dt);
        return face;
      }
      still = 0;
      const to = Math.atan2(-Math.sin(yaw) * ahead + Math.cos(yaw) * side, -Math.cos(yaw) * ahead - Math.sin(yaw) * side), off = around(to - face), most = 3.4 - 1.6 * clamp(speed / TOP, 0, 1);
      // It slows down for a bend, and hardly moves while it points the wrong way.
      const want = TOP * Math.max(0.35, push) * (1 - 0.6 * Math.min(1, Math.abs(off) / 1.6));
      speed += clamp(want - speed, -ROLL * 1.5 * dt, (speed < 0 ? BRAKE : PULL) * dt);
      return face + clamp(off * 5, -most, most) * dt;
    },
  };
}

/** Which way you set off from the rack beside you: past it and inwards, so that the sign is never between you and the camera. Nothing where no rack is near. */
export const leave = (x: number, z: number) => {
  const from = DOCKS.find(one => Math.hypot(one.x - x, one.z - z) < 6); if (!from) return null;
  const out = Math.atan2(x - from.x, z - from.z), middle = Math.atan2(-x, -11 - z);
  return out + (around(middle - out) < 0 ? -1.15 : 1.15);
};
