import * as T from 'three';
import { FOUNTAIN, heading, settle, type Seat } from './ground';
import type { Corner } from './wire';

/** Somebody who could be in the picture. */
type Face = { x: number; z: number; face: number; speed: number; asideX: number; asideZ: number; hidden: boolean; seat: Seat | null; watching: boolean; size: number };
type View = { me: number; people: Map<number, Face>; corners: Corner[]; live: number[]; seats: Seat[]; lamps: { x: number; z: number }[]; portrait: boolean; showing: boolean; toast: boolean };
/** A camera on rails: where it starts and ends, what it looks at on the way, how narrow the lens is, how long it lasts, and whether it is still worth watching. */
type Shot = { eye: [T.Vector3, T.Vector3]; aim: [T.Vector3, T.Vector3]; fov: number; long: number; good?: () => boolean };

const at = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
/** How long somebody leaves everything alone before the camera goes its own way. */
export const IDLE = 30;

/**
 * Films the square for whoever stands and watches, as a crew at a concert would: the
 * giant most of the time, and in between the faces in front of it, you among them, and
 * the square from above. It only ever moves the camera. You stay where you are.
 * With `calm` every shot stands still, for whoever asked for less motion.
 */
export function director(look: () => View, clear: (at: T.Vector3, room: number) => void, calm = false) {
  let toasting = false, turn = 0, shot: Shot | null = null, gone = 0, seen = -1;
  const eye = new T.Vector3(), aim = new T.Vector3();

  /** Nobody stands between the camera and whoever it films. */
  const open = (from: T.Vector3, x: number, z: number, { people, me }: View, but: number) => {
    const dx = x - from.x, dz = z - from.z, long = dx * dx + dz * dz;
    for (const [n, one] of people) {
      if (n === but || one.hidden && n !== me) continue;
      const px = one.x + one.asideX - from.x, pz = one.z + one.asideZ - from.z, along = (px * dx + pz * dz) / long;
      if (along > -0.25 && along < 0.9 && Math.hypot(px - dx * along, pz - dz * along) < 0.5) return false;
    }
    return true;
  };
  /** The first of these rails with no lamp post close by, or in front of what it films. */
  const free = ({ lamps, portrait }: View, ...rails: Shot[]) => rails.find(({ eye: [a, b], aim: [c, d], fov }) => {
    const half = Math.atan(Math.tan(fov * Math.PI / 360) * (portrait ? 0.5 : 1.9));
    for (let part = 0; part <= 1; part += 0.2) {
      const x = a.x + (b.x - a.x) * part, z = a.z + (b.z - a.z) * part, dx = c.x + (d.x - c.x) * part - x, dz = c.z + (d.z - c.z) * part - z, long = Math.hypot(dx, dz);
      for (const { x: px, z: pz } of lamps) {
        const off = Math.hypot(px - x, pz - z), angle = Math.abs(Math.atan2(dx * (pz - z) - dz * (px - x), dx * (px - x) + dz * (pz - z)));
        if (off < 1.4 || angle < half + 0.05 && off < 4.5 || angle < 0.2 && off < Math.min(long, 16)) return false;
      }
    }
    return true;
  }) ?? null;
  /** Someone's face from in front, a little to one side, sliding past. */
  const face = (n: number, one: Face, towards: number, view: View, away: number): Shot | null => {
    const x = one.x + one.asideX, z = one.z + one.asideZ, high = 1.55 * one.size;
    for (const side of turn % 2 ? [0.42, -0.42] : [-0.42, 0.42]) {
      const spot = (angle: number) => at(x + Math.sin(towards + angle) * away, high + 0.06, z + Math.cos(towards + angle) * away), from = spot(side), to = spot(side * 0.45);
      // Leaves room on the side they look to.
      const past = -Math.sign(side) * (view.portrait ? 0.05 : 0.4), mid = at(x + Math.cos(towards) * past, high - 0.1, z - Math.sin(towards) * past);
      const shot = open(from, x, z, view, n) && open(to, x, z, view, n) && free(view, { eye: [from, to], aim: [mid, mid], fov: view.portrait ? 40 : 29, long: 7 });
      // Cut away when they walk off, or when somebody stops in front of them.
      if (shot) return { ...shot, good: () => Math.hypot(one.x + one.asideX - x, one.z + one.asideZ - z) < 0.45 && open(eye, x, z, look(), n) };
    }
    return null;
  };
  const you = (view: View) => { const one = view.people.get(view.me); return one && !one.seat ? face(view.me, one, one.face, view, 2.9) : null; };
  /** A few of those in front, from where the host stands. */
  const crowd = ({ x, z, s }: Corner, view: View) => {
    const near = [...view.people].filter(([n, one]) => n !== view.me && !one.hidden && !one.seat && one.watching && one.speed < 0.2 && Math.hypot(one.x - x, one.z - z) < 9 * s).sort(([, a], [, b]) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    // Not the same face twice in a row, and only so many tries.
    const front = near.slice(0, 16).filter(([n]) => n !== seen).sort(() => Math.random() - 0.5);
    for (const [n, one] of front) { const shot = face(n, one, Math.atan2(x - one.x, z - one.z), view, 3.2); if (shot) { seen = n; return shot; } }
    return null;
  };
  /** The giant from the ground, from one side or the other, closing in. */
  const giant = (corner: Corner, view: View, side: number) => {
    // A giant is a flat picture of light, so it is never filmed from too far round.
    const { x, z, s } = corner, out = heading(corner), back = view.portrait ? 14 : 10.4;
    const spot = (angle: number, away: number) => { const [px, pz] = settle(x + Math.sin(out + angle) * away * s, z + Math.cos(out + angle) * away * s, view.corners); return at(px, 2.25, pz); };
    return free(view, ...[side, side * 0.5, side * 1.3, -side, 0, -side * 1.3].map((turned): Shot => ({ eye: [spot(turned - 0.1, back), spot(turned + 0.1, back - 2)], aim: [at(x, 3.9 * s, z), at(x, 4.4 * s, z)], fov: view.portrait ? 60 : 48, long: 13 })));
  };
  /** The giant over everybody's heads, with the hall behind. */
  const above = ({ x, z, s }: Corner, { portrait }: View): Shot => ({ eye: [at(x - 5, 6.4, z + (portrait ? 19 : 16) * s), at(x + 4, 9, z + (portrait ? 21 : 18) * s)], aim: [at(x + (portrait ? 0 : 2), 4, z - 6), at(x + (portrait ? 0 : 1), 4.4, z - 6)], fov: portrait ? 62 : 50, long: 12 });
  const hall = (view: View) => free({ ...view, lamps: [...view.lamps, ...view.corners] }, ...[-7, 7, -4, 4, 0, -10, 10].map((x): Shot => ({ eye: [at(x, 1.1, -25.6), at(x * 0.6, 1.5, -28)], aim: [at(0, 8.5, -56), at(0, 9.5, -56)], fov: view.portrait ? 62 : view.showing ? 56 : 46, long: 12 })));
  /** Round the fountain, low over the water and up to the figure on top. */
  const wishing = ({ portrait }: View): Shot => { const side = turn % 2 ? 1 : -1, round = (turned: number, away: number, high: number) => at(FOUNTAIN.x + Math.sin(turned * side) * away, high, FOUNTAIN.z + Math.cos(turned * side) * away); return { eye: [round(0.95, portrait ? 11.5 : 9, 1.7), round(0.35, portrait ? 11 : 8.4, 2.5)], aim: [at(FOUNTAIN.x, 2.1, FOUNTAIN.z), at(FOUNTAIN.x, 2.7, FOUNTAIN.z)], fov: portrait ? 62 : 48, long: 13 }; };
  const wide = ({ portrait }: View, on?: Corner): Shot => ({ eye: [at(9, 6.2, 12), at(-3, 10, 14.5)], aim: portrait && on ? [at(on.x, 5, on.z), at(on.x, 5.5, on.z)] : [at(0, 6, -40), at(0, 6.5, -40)], fov: portrait ? 64 : 54, long: 14 });
  /** Midnight on New Year's Eve: the whole number and the sky over it, from one side to the other. */
  const midnight = ({ portrait }: View, way: number): Shot => ({ eye: [at(-5 * way, 3.4, 9), at(5 * way, 5, 6)], aim: [at(0, portrait ? 19 : 17, -44), at(0, portrait ? 20 : 18, -44)], fov: portrait ? 72 : 60, long: 24 });
  const bench = (view: View) => {
    const { seats, portrait } = view, seat = seats[(turn * 7) % seats.length]; if (!seat) return null;
    // Along the row of benches under the trees.
    const x = seat.x - seat.spot[0], z = seat.z - seat.spot[1], long = Math.hypot(x, z) || 1, [sx, sz] = [-z / long, x / long], spot = (by: number, back: number) => at(seat.spot[0] - x / long * back + sx * by, 1.3, seat.spot[1] - z / long * back + sz * by);
    const mid = at(seat.x + x / long * 2, portrait ? 2.6 : 1.9, seat.z + z / long * 2);
    return free(view, ...[1, -1].map((way): Shot => ({ eye: [spot(-4.5 * way, 2.5), spot(-2.5 * way, 3.2)], aim: [mid, mid.clone().add(at(sx * way, 0, sz * way))], fov: portrait ? 56 : 44, long: 11, good: () => !look().showing })));
  };

  const pick = (): Shot => {
    const view = look(); if (view.toast) return midnight(view, turn++ % 2 ? -1 : 1);
    const me = view.people.get(view.me), away = (i: number) => Math.hypot(view.corners[i].x - (me?.x ?? 0), view.corners[i].z - (me?.z ?? 0));
    const on = view.live.length ? view.corners[view.live.reduce((a, b) => away(b) < away(a) ? b : a)] : null;
    // The host is on screen for three quarters of the time.
    const plan: (() => Shot | null)[] = view.showing ? on ? [() => hall(view), () => giant(on, view, 0.35), () => wide(view, on), () => crowd(on, view)] : [() => hall(view), () => wide(view), () => you(view)]
      : on ? [() => giant(on, view, 0.35), () => crowd(on, view), () => above(on, view), () => giant(on, view, -0.5), () => you(view), () => giant(on, view, 0.6), () => crowd(on, view), () => wide(view, on)]
      : [() => wide(view), () => wishing(view), () => you(view), () => hall(view), () => bench(view)];
    for (let i = 0; i < plan.length; i++) { const next = plan[turn++ % plan.length](); if (next) return next; }
    return wide(view);
  };

  return {
    eye, aim,
    /** Moves the running shot on. Says how narrow the lens is, and whether this is the first picture of a new shot. */
    step(dt: number) {
      const { toast } = look(), cut = !shot || toast !== toasting || (gone += dt) > shot.long || gone > 1.6 && shot.good?.() === false; if (cut) { toasting = toast; shot = pick(); gone = 0; }
      const { eye: [a, b], aim: [c, d], fov, long } = shot!, part = calm ? 0.5 : gone / long; eye.lerpVectors(a, b, part); aim.lerpVectors(c, d, part); clear(eye, 1.1);
      return { fov, cut };
    },
    stop() { shot = null; turn = 0; },
  };
}
