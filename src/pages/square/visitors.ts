import { ground, restful, settle, SOLID, type Rest } from './ground';
import { randomLook } from './look';
import type { Corner, Look, Pose } from './wire';

/** People who are on Riftn right now but not in the square stroll about in it, so many at most. */
export const VISITORS = 100;
/** Their numbers start above any the server hands out. */
export const FIRST = 70_000;
const STOPS = 7, PACE = 1.25;
/** How long it takes to get going, and to come to a stop, in seconds. */
const SETS_OFF = 0.5;
/** How much of the way is done after some time, for somebody who starts and stops like a person. */
const eased = (gone: number, walk: number) => {
  const ends = Math.min(gone, walk - gone), far = ends < SETS_OFF ? ends * ends / (2 * SETS_OFF) : ends - SETS_OFF / 2, share = far / (walk - SETS_OFF);
  return gone < walk / 2 ? share : 1 - share;
};

/** The same row of chances for everybody who looks, so they all see the same people. */
export const chances = (seed: number) => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** How many visitors to show: whoever is on Riftn and not in here, while the square has room. */
export const strollers = (online: number, here: number, room = 1000) => Math.max(0, Math.min(VISITORS, Math.floor(online || 0) - here, room - here));

type Leg = { x: number; z: number; toX: number; toZ: number; walk: number; stay: number; face: number; rest: Rest };
/** Where a visitor goes all day: from one spot to the next, round and round, never through a stage. */
export function stroller(k: number, corners: Corner[]) {
  const roll = chances(k * 7919 + 13), blocks = [...corners.map(({ x, z, s }) => ({ x, z, room: 3.5 * s + 0.5 })), ...SOLID.map(one => ({ ...one, room: one.room + 0.9 }))];
  const spot = (): [number, number] => { const turn = roll() * Math.PI * 2, out = Math.sqrt(roll()) * 0.93; return restful(...settle(Math.cos(turn) * out * ground.rx, ground.z + Math.sin(turn) * out * ground.rz, corners)); };
  const free = ([ax, az]: number[], [bx, bz]: number[]) => blocks.every(({ x, z, room }) => {
    const dx = bx - ax, dz = bz - az, part = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(ax + dx * part - x, az + dz * part - z) > room - 0.55;
  });
  const stops = [spot()]; for (let tries = 0; stops.length < STOPS && tries < 400; tries++) { const next = spot(), last = stops[stops.length - 1], far = Math.hypot(next[0] - last[0], next[1] - last[1]); if (far > 5 && far < 32 && free(last, next)) stops.push(next); }
  // Back the way they came, so that the last step leads to the first.
  const way = [...stops, ...stops.slice(1, -1).reverse()], pace = PACE * (0.85 + roll() * 0.3);
  const legs = way.map(([x, z], i): Leg => { const [toX, toZ] = way[(i + 1) % way.length], stay = 8 + roll() ** 2 * 50, tired = stay > 22 ? roll() : 1, far = Math.hypot(toX - x, toZ - z); return { x, z, toX, toZ, walk: far && far / pace + SETS_OFF, stay, rest: tired < 0.06 ? 2 : tired < 0.26 ? 1 : 0, face: roll() < 0.6 ? Math.atan2(-toX, -60 - toZ) + (roll() - 0.5) * 0.9 : roll() * Math.PI * 2 }; });
  const all = legs.reduce((sum, { walk, stay }) => sum + walk + stay, 0), ahead = roll() * all;
  return {
    look: randomLook(roll) as Look,
    /** Where they are at a moment by the clock, in seconds. */
    at(seconds: number): Pose {
      let left = (seconds + ahead) % all;
      for (const { x, z, toX, toZ, walk, stay, face, rest } of legs) {
        if (left < walk) { const part = eased(left, walk); return [x + (toX - x) * part, z + (toZ - z) * part, Math.atan2(toX - x, toZ - z), 1]; }
        left -= walk; if (left < stay) return [toX, toZ, face, rest]; left -= stay;
      }
      const { toX, toZ, face } = legs[legs.length - 1]; return [toX, toZ, face, 0];
    },
  };
}
