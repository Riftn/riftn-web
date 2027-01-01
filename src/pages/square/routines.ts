import * as T from 'three';
import { limbs } from './arms';
import { ROUND, climbing } from './climb';

/**
 * What the street performers do with their bodies. Nobody recorded these moves,
 * but for the climb: each is worked out from somebody standing still, a few poses a second, and
 * joins the crowd's own moves in the same texture.
 */
type Span = [from: number, count: number, rate: number, speed: number];
type Three = [x: number, y: number, z: number];
/** One hand: where the wrist is, where the fingers point, and which way the palm faces. As if it were the right one, so x is negative on its own side. */
type Hand = { at: Three; points: Three; faces: Three; pole?: Three };
/** One pose: both hands, how far the body bows at the waist, and how it leans as a whole: forwards, and to its left. */
type Pose = { right?: Hand; left?: Hand; bow?: number; lean?: [number, number]; twist?: number; nod?: number; look?: number; legs?: Legs };
/** One foot: where the ankle is over the ground, how far it is turned out, and how far the heel is up. As if it were the right one. */
type Foot = { at: Three; turn?: number; heel?: number };
/** With legs, the hips go somewhere too, the lean is of all above them, and the whole body is turned by `face`. The hands then stay where they are put, whatever the body does. */
type Legs = { hips: Three; right: Foot; left: Foot; face?: number };
type Routine = { sex: 0 | 1; long: number; rate: number; flat?: boolean; at: (t: number) => Pose };

const TAU = Math.PI * 2, ease = T.MathUtils.smootherstep, mix = T.MathUtils.lerp;
/** Up at `a`, down again by `b`, each over `soft` seconds. */
const during = (t: number, a: number, b: number, soft: number) => ease(t, a, a + soft) * (1 - ease(t, b - soft, b));
/** Seconds each lasts. A routine that is not a loop holds its last pose. */
export const LONG = { present: 4, cards: 6, orb: 8, tap: 3, bow: 4, wall: 8, rope: 8, wind: 4, lid: 6, climb: ROUND.seconds };

/** Where the cards leave one hand and land in the other, `t` seconds in: right and left, before the body around them. */
export const dealing = (t: number): [Three, Three] => {
  const swap = Math.sin(t / LONG.cards * TAU), wide = 0.4 + 0.08 * Math.sin(t / LONG.cards * TAU * 2);
  return [[-wide, 1.24 + 0.3 * swap, 0.36], [wide, 1.24 - 0.3 * swap, 0.36]];
};
/** Where the light floats, `t` seconds in. */
export const floating = (t: number): Three => [0.13 * Math.sin(t / LONG.orb * TAU), 1.36 + 0.09 * Math.sin(t / LONG.orb * TAU * 2), 0.42];

const bow = (t: number): Pose => { const down = during(t, 0.3, 3.8, 1.1); return {
  bow: down * 0.95, nod: down * 0.25,
  right: { at: [mix(-0.3, -0.02, down), mix(0.95, 1.12, down), mix(0.1, 0.27, down)], points: [mix(0, 1, down), mix(-1, 0.1, down), 0.15], faces: [mix(1, 0, down), 0, mix(0, -1, down)] },
  left: { at: [mix(-0.3, -0.62, down), mix(0.95, 1.2, down), mix(0.1, -0.1, down)], points: [mix(0, -1, down), mix(-1, 0.25, down), 0.05], faces: [mix(1, 0, down), mix(0, 0.4, down), mix(0, 1, down)] },
}; };

const ROUTINES = {
  /** Arms out to the crowd. */
  present: { sex: 1, long: LONG.present, rate: 4, flat: true, at: t => { const sway = Math.sin(t / LONG.present * TAU); return { twist: sway * 0.12,
    right: { at: [-0.6, 1.3 + 0.05 * sway, 0.24], points: [-0.85, 0.35, 0.3], faces: [0.1, 0.75, 0.6] }, left: { at: [-0.6, 1.3 - 0.05 * sway, 0.24], points: [-0.85, 0.35, 0.3], faces: [0.1, 0.75, 0.6] } }; } },
  /** Cards from hand to hand. */
  cards: { sex: 1, long: LONG.cards, rate: 6, at: t => { const [r, l] = dealing(t); return { twist: 0.06 * Math.sin(t / LONG.cards * TAU),
    right: { at: [r[0] - 0.05, r[1] - 0.04, r[2] - 0.06], points: [0.35, 0.3, 0.9], faces: [0.95, 0, -0.3] }, left: { at: [-l[0] - 0.05, l[1] - 0.04, l[2] - 0.06], points: [0.35, 0.3, 0.9], faces: [0.95, 0, -0.3] } }; } },
  /** Both hands round something that floats. */
  orb: { sex: 1, long: LONG.orb, rate: 5, flat: true, at: t => { const [x, y, z] = floating(t), a = t / LONG.orb * TAU * 2, hand = (side: 1 | -1, turn: number): Hand => { const c = Math.cos(turn), s = Math.sin(turn); return { at: [side * x - 0.2 * c - 0.03, y + 0.17 * s * side - 0.02, z - 0.1], points: [0.25 * s * side, 0.35, 0.9], faces: [c, -s * side, 0.1] }; }; return { nod: 0.12, right: hand(1, 0.6 * Math.sin(a)), left: hand(-1, 0.6 * Math.sin(a)) }; } },
  /** The wand on the brim of the hat, twice, and a flourish. The hat stands to the left. */
  tap: { sex: 1, long: LONG.tap, rate: 8, at: t => { const hit = Math.max(during(t, 0.35, 0.95, 0.28), during(t, 1.05, 1.65, 0.28)), up = ease(t, 1.7, 2.4); return { twist: 0.35 * (1 - up),
    right: { at: [mix(0.06, -0.38, up), mix(1.32 - 0.2 * hit, 1.72, up), mix(0.42, 0.3, up)], points: [mix(0.5, -0.1, up), mix(0.1, 0.9, up), mix(0.85, 0.3, up)], faces: [mix(0.3, 0.7, up), mix(-0.95, 0, up), mix(0, 0.6, up)] },
    left: { at: [mix(-0.42, -0.55, up), mix(1.12, 1.45, up), 0.3], points: [mix(-0.2, -0.7, up), mix(0, 0.6, up), 0.8], faces: [mix(0.2, 0.3, up), mix(1, 0.6, up), mix(0, 0.5, up)] } }; } },
  bow: { sex: 1, long: LONG.bow, rate: 6, flat: true, at: bow },
  curtsy: { sex: 0, long: LONG.bow, rate: 6, flat: true, at: bow },
  /** The statue: a hand at the brim of the hat, the other behind the back. */
  statue: { sex: 1, long: 1, rate: 1, at: () => ({ twist: -0.12, nod: 0.06, right: { at: [-0.23, 1.72, 0.13], points: [0.55, 0.45, 0.35], faces: [0.5, -0.5, -0.7], pole: [-1, -0.1, 0.1] }, left: { at: [-0.1, 1.08, -0.2], points: [0.95, 0.1, -0.1], faces: [0, 0.1, -1], pole: [-0.8, -0.2, -0.6] } }) },
  /** A wall that is not there. The hands take turns to feel along it, up on the toes and down at the knees, and lie still while they touch it. */
  wall: { sex: 0, long: LONG.wall, rate: 10, flat: true, at: t => {
    const over = (t: number) => 0.24 * Math.sin(t / LONG.wall * TAU), tall = (t: number) => during(t, 0.5, 3, 0.8), low = (t: number) => during(t, 3.7, 7.3, 1.1), BEAT = 0.8;
    const hand = (side: 1 | -1, late: number): Hand => {
      const at = (t + late) / BEAT / 2, step = Math.floor(at), go = ease(at - step, 0, 0.3), spots = [[-0.3, 1.36], [-0.5, 1.5], [-0.22, 1.6], [-0.44, 1.24], [-0.16, 1.44]];
      const spot = (step: number) => { const [x, y] = spots[(step + 5) % 5], when = ((step * 2 * BEAT - late) % 8 + 8) % 8; return [x + side * over(when), y + 0.24 * tall(when) - 0.52 * low(when)]; }, [a, b] = [spot(step), spot(step + 1)];
      return { at: [mix(a[0], b[0], go), mix(a[1], b[1], go), 0.47 - 0.16 * Math.sin(go * Math.PI)], points: [-0.12, 1, 0.04 + 0.5 * Math.sin(go * Math.PI)], faces: [0, 0.02, 1], pole: [-0.9, -0.6, -0.1] };
    };
    const x = over(t), up = tall(t), down = low(t);
    return { lean: [0.05 + 0.12 * down, -x * 0.25], twist: -x * 0.5, nod: 0.22 * down - 0.32 * up, look: x * 1.6, right: hand(1, 0), left: hand(-1, BEAT),
      legs: { hips: [x, 0.05 * up - 0.34 * down - 0.02, -0.02 - 0.06 * down], right: { at: [-0.24, 0, -0.05], turn: 0.35, heel: 0.45 * up + Math.max(0, x) * 1.6 + 0.35 * down }, left: { at: [-0.24, 0, -0.05], turn: 0.35, heel: 0.45 * up + Math.max(0, -x) * 1.6 } } };
  } },
  /** A rope with somebody strong at the other end: three heaves, and then the other side gives one back. */
  rope: { sex: 0, long: LONG.rope, rate: 10, at: t => {
    const beat = t % 2, slip = during(t, 6, 7.9, 0.45), pull = t < 6 ? ease(beat, 0.25, 1) * (1 - ease(beat, 1.5, 2)) : 0, strain = 0.012 * Math.sin(t * 23) * pull;
    const hand = (front: number, late: number): Hand => { const back = t < 6 ? ease(beat, 0.25, 1) * (1 - ease(beat, 1.2 + late, 1.6 + late)) : 0, over = t < 6 ? Math.sin(ease(beat, 1.2 + late, 1.6 + late) * Math.PI) : 0; return { at: [-0.04, 1.08 + 0.09 * over + strain - 0.12 * slip, front - 0.36 * back + 0.42 * slip], points: [0.75, 0.1, 0.6], faces: [0.5, -0.5, -0.7], pole: [-0.9, -0.5, -0.2] }; };
    const hop = 0.06 * Math.abs(Math.sin(during(t, 6, 7.9, 0.45) * Math.PI * 2));
    return { lean: [-0.2 - 0.3 * pull + 0.62 * slip, 0], nod: 0.25 * pull - 0.35 * slip, right: hand(0.28, 0), left: hand(0.56, 0.35),
      legs: { face: 1.15, hips: [0, -0.17 - 0.07 * pull + 0.05 * slip, 0.02 - 0.24 * pull + 0.26 * slip], right: { at: [-0.13, hop, -0.42 + 0.3 * slip], turn: 0.7, heel: 0.7 * slip }, left: { at: [-0.1, hop * 0.6, 0.34 + 0.2 * slip], turn: 0.1, heel: -0.22 * pull } } };
  } },
  /** Walking into a gale and getting nowhere, one arm up against it. */
  wind: { sex: 0, long: LONG.wind, rate: 10, flat: true, at: t => {
    const gust = 0.5 - 0.5 * Math.cos(t / LONG.wind * TAU), foot = (late: number): Foot => { const p = (t / 2 + late) % 1, air = ease(p, 0, 0.42), back = Math.max(0, (p - 0.42) / 0.58); return p < 0.42 ? { at: [-0.1, 0.13 * Math.sin(air * Math.PI), mix(-0.44, 0.24, air)], heel: 0.75 * (1 - air), turn: 0.1 } : { at: [-0.1, 0, mix(0.24, -0.44, back)], heel: 0.75 * ease(back, 0.55, 1), turn: 0.1 }; }, sway = Math.sin(t / 2 * TAU);
    return { lean: [0.42 + 0.12 * gust, 0.03 * sway], twist: 0.14 * sway, nod: 0.12 - 0.3 * gust * 0.5,
      right: { at: [-0.02, 1.5 + 0.05 * gust, 0.62], points: [0.9, 0.4, 0.05], faces: [0, 0.1, 1], pole: [-1, -0.4, 0.2] }, left: { at: [-0.34, 1.02 + 0.08 * sway, -0.12 - 0.2 * gust], points: [-0.3, -0.5, -0.8], faces: [0.7, -0.2, -0.5], pole: [-0.7, 0.2, -0.8] },
      legs: { face: 1.1, hips: [0, -0.13 + 0.02 * Math.cos(t * TAU), -0.1 - 0.1 * gust], right: foot(0), left: foot(0.5) } };
  } },
  /** Under a lid that comes down, and is pushed up again with everything there is. */
  lid: { sex: 0, long: LONG.lid, rate: 10, flat: true, at: t => {
    const down = ease(t, 0.3, 2.6) * (1 - ease(t, 3.6, 5.4)), force = during(t, 2.4, 5.2, 0.5), shake = 0.012 * Math.sin(t * 27) * force, hand: Hand = { at: [-0.3, 1.86 - 0.52 * down + shake, 0.1], points: [-0.45, 0.05, 0.85], faces: [0, 1, 0], pole: [-1, -0.5, 0.15] };
    return { nod: -0.4 + 0.45 * down, lean: [0.1 * down, 0.06 * Math.sin(t / LONG.lid * TAU * 2)], right: hand, left: hand,
      legs: { hips: [0.05 * Math.sin(t / LONG.lid * TAU), 0.02 - 0.42 * down + shake * 0.6, -0.12 * down], right: { at: [-0.27, 0, -0.04], turn: 0.65, heel: 0.35 * (1 - down) }, left: { at: [-0.27, 0, -0.04], turn: 0.65, heel: 0.35 * (1 - down) } } };
  } },
} satisfies Record<string, Routine>;

export type Trick = keyof typeof ROUTINES | 'climb';
const names = Object.keys(ROUTINES) as (keyof typeof ROUTINES)[], count = (name: keyof typeof ROUTINES) => ROUTINES[name].long * ROUTINES[name].rate;
/** How many poses all of them take. */
export const POSES = names.reduce((sum, name) => sum + count(name), ROUND.poses);

const HIPS = 0, SPINE = [1, 2, 3], HEAD = [4, 5], ARMS = [6, 7, 8, 9, 10, 11, 12, 17, 18, 19, 20, 21, 22, 23], TOP = [...SPINE, ...HEAD, ...ARMS], ALL = Array.from({ length: 28 }, (_, i) => i);
const turned = (x: number, y: number, z: number) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z)), vec = (from: Three) => new T.Vector3(...from);

/** Writes them all into `poses` from row `at` on. Tells where each one is. */
export function rehearse(poses: Float32Array, joints: number, tall: number, known: { stand: Span; phone: Span }[], at: number): Record<Trick, Span> {
  const spans = {} as Record<Trick, Span>;
  for (const name of names) {
    const { sex, rate, at: pose, flat } = ROUTINES[name] as Routine, many = count(name), { stand, phone } = known[sex], body = limbs(poses, joints, tall, sex, phone, flat), waist = new T.Vector3(0, sex ? 1.02 : 0.98, 0), neck = new T.Vector3(0, sex ? 1.56 : 1.5, -0.02);
    for (let i = 0; i < many; i++) {
      const row = at + i, { right, left, bow = 0, lean, twist = 0, nod = 0, look = 0, legs } = pose(i / rate);
      // One pose from the recording for all of them: what moves is what we move.
      body.copy(stand[0] + 6, row);
      if (bow || twist) SPINE.forEach((joint, k) => { const above = TOP.filter(one => one >= joint); body.tilt(row, above, turned(bow / 3, twist / 3, 0), waist.clone().setY(waist.y + k * 0.1).setZ(bow * k * 0.05)); });
      if (nod || look) body.tilt(row, HEAD, turned(nod, look, 0), neck);
      if (legs) {
        body.shift(row, [HIPS, ...TOP], vec(legs.hips)); if (lean) body.tilt(row, TOP, turned(lean[0], 0, lean[1]), vec(legs.hips).setY(legs.hips[1] + 0.95));
        for (const [foot, other] of [[legs.right, false], [legs.left, true]] as const) body.step(row, vec(foot.at).setY(foot.at[1] + 0.0995), foot.turn ?? 0, foot.heel ?? 0, other);
        for (const [hand, other] of [[right, false], [left, true]] as const) if (hand) body.bend(row, vec(hand.at), vec(hand.points).normalize(), vec(hand.faces).normalize(), vec(hand.pole ?? [-0.6, -0.9, -0.1]), other);
        if (legs.face) body.tilt(row, ALL, turned(0, legs.face, 0), new T.Vector3()); continue;
      }
      for (const [hand, other] of [[right, false], [left, true]] as const) if (hand) {
        const point = (from: Three) => { const v = vec(from); if (other) v.x = -v.x; if (bow) { v.sub(waist).applyQuaternion(turned(bow, twist, 0)).add(waist); } else v.applyQuaternion(turned(0, twist, 0)); if (other) v.x = -v.x; return v; }, way = (from: Three) => point([from[0] + waist.x, from[1] + waist.y, from[2] + waist.z]).sub(point([waist.x, waist.y, waist.z])).normalize();
        body.bend(row, point(hand.at), way(hand.points), way(hand.faces), way(hand.pole ?? [-0.6, -0.9, -0.1]), other);
      }
      if (lean) body.tilt(row, ALL.slice(HIPS), turned(lean[0], 0, lean[1]), new T.Vector3());
    }
    spans[name] = [at, many, rate, 0]; at += many;
  }
  // Seen from the side, a ladder reads best.
  climbing(poses, tall, at); { const body = limbs(poses, joints, tall, 0, known[0].phone); for (let i = 0; i < ROUND.poses; i++) body.tilt(at + i, ALL, turned(0, 1.05, 0), new T.Vector3()); } spans.climb = [at, ROUND.poses, ROUND.poses / ROUND.seconds, 0];
  return spans;
}
