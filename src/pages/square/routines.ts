import * as T from 'three';
import { limbs } from './arms';
import { ROUND, climbing } from './climb';
import { BAR, DECK, LEAN, STEER } from './ride';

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
type Pose = { right?: Hand; left?: Hand; bow?: number; lean?: [number, number]; twist?: number; nod?: number; look?: number; legs?: Legs; /** How far all of it leans over to its right, round the ground it stands on. */ roll?: number };
/** One foot: where the ankle is over the ground, how far it is turned out, and how far the heel is up. As if it were the right one. */
type Foot = { at: Three; turn?: number; heel?: number };
/** With legs, the hips go somewhere too, the lean is of all above them, and the whole body is turned by `face`. The hands then stay where they are put, whatever the body does. */
type Legs = { hips: Three; right: Foot; left: Foot; face?: number };
type Routine = { sex: 0 | 1; long: number; rate: number; flat?: boolean; at: (t: number) => Pose };

const TAU = Math.PI * 2, ease = T.MathUtils.smootherstep, mix = T.MathUtils.lerp;
/** Up at `a`, down again by `b`, each over `soft` seconds. */
const during = (t: number, a: number, b: number, soft: number) => ease(t, a, a + soft) * (1 - ease(t, b - soft, b));
/** Seconds each lasts. A routine that is not a loop holds its last pose. */
export const LONG = { present: 4, cards: 6, orb: 8, tap: 3, bow: 4, wall: 8, rope: 8, wind: 4, lid: 6, ledge: 8, balloon: 10, flower: 8, juggle: 2.4, silks: 3, lift: 10, ring: 1, read: 6, gaze: 8, spirits: 5, stir: 4, shake: 3, offer: 6, ponder: 6, reach0: 2, climb: ROUND.seconds };

/** Where the cards leave one hand and land in the other, `t` seconds in: right and left, before the body around them. */
export const dealing = (t: number): [Three, Three] => {
  const swap = Math.sin(t / LONG.cards * TAU), wide = 0.4 + 0.08 * Math.sin(t / LONG.cards * TAU * 2);
  return [[-wide, 1.24 + 0.3 * swap, 0.36], [wide, 1.24 - 0.3 * swap, 0.36]];
};
/** Where the light floats, `t` seconds in. */
export const floating = (t: number): Three => [0.13 * Math.sin(t / LONG.orb * TAU), 1.36 + 0.09 * Math.sin(t / LONG.orb * TAU * 2), 0.42];

/** Seconds from one throw to the next. Left and right take turns. */
export const TOSS = 0.4;
/** Where the wrist of somebody who juggles is, `t` seconds in. It throws near the middle and catches further out. */
export const tossing = (t: number, left: boolean): Three => { const a = (t / TOSS / 2 + (left ? 0.5 : 0)) * TAU; return [(0.25 + 0.09 * Math.cos(a)) * (left ? 1 : -1), 1.08 - 0.1 * Math.sin(a), 0.36]; };
/** Where the silk comes out of the left fist, and where the right hand has pulled it to, `t` seconds in. Two pulls to a round. */
export const pulling = (t: number): [Three, Three] => {
  const k = t % (LONG.silks / 2) / (LONG.silks / 2), out = ease(k, 0.12, 0.62), back = ease(k, 0.7, 1), go = out * (1 - back);
  return [[0.13, 1.22, 0.4], [mix(0.06, -0.58, go), mix(1.27, 1.62, go) + 0.06 * Math.sin(back * Math.PI), mix(0.4, 0.3, go)]];
};
/** How high he floats, `t` seconds after he lets go of the ground. */
export const rising = (t: number) => { const up = ease(t, 0.6, 3.6) * (1 - ease(t, 7.4, 9.6)); return up * (0.42 + 0.04 * Math.sin(t * 1.9)); };

/** How the statue stands, one pose after the other. */
const stood = (pose: Pose): Routine => ({ sex: 1, long: 1, rate: 1, at: () => pose });

const bow = (t: number): Pose => { const down = during(t, 0.3, 3.8, 1.1); return {
  bow: down * 0.95, nod: down * 0.25,
  right: { at: [mix(-0.3, -0.02, down), mix(0.95, 1.12, down), mix(0.1, 0.27, down)], points: [mix(0, 1, down), mix(-1, 0.1, down), 0.15], faces: [mix(1, 0, down), 0, mix(0, -1, down)] },
  left: { at: [mix(-0.3, -0.62, down), mix(0.95, 1.2, down), mix(0.1, -0.1, down)], points: [mix(0, -1, down), mix(-1, 0.25, down), 0.05], faces: [mix(1, 0, down), mix(0, 0.4, down), mix(0, 1, down)] },
}; };

/** Sitting at a table with the feet under it. */
const SEATED: Legs = { hips: [0, -0.43, 0], right: { at: [-0.13, 0, 0.34], turn: 0.12 }, left: { at: [-0.14, 0, 0.26], turn: 0.15 } };
const RESTS: Hand = { at: [-0.2, 0.83, 0.36], points: [0.75, -0.05, 0.6], faces: [0, -1, 0], pole: [-1, -0.5, 0] };
/** Chin on a hand, eyes on the board. */
const think = (t: number): Pose => { const sway = Math.sin(t / LONG.ponder * TAU); return { lean: [0.3 + 0.015 * sway, 0], nod: 0.12 + 0.02 * sway, look: 0.1 * Math.sin(t / LONG.ponder * TAU * 2), legs: SEATED, right: { at: [-0.05, 1.01, 0.33], points: [0.3, 0.9, -0.2], faces: [0.1, 0.1, -1], pole: [-0.5, -1, 0.5] }, left: RESTS }; };
/** Where on the board a hand can go: how far to the side and how far out. */
export const REACHES = [-0.2, 0, 0.2].flatMap(x => [[x, 0.58], [x, 0.76], [x, 0.95]]);
/** Out to a piece, and back. */
const reach = (which: number) => (t: number): Pose => { const [x, z] = REACHES[which], out = during(t, 0, 2, 0.75), far = mix(0.3, 0.16 + z * 0.42, out); return { lean: [far, 0], twist: 0.18 * out, nod: 0.12, legs: SEATED, right: { at: [mix(-0.2, x - 0.03, out), mix(0.86, 0.95 - 0.02 * Math.sin(t * 9) * out, out), mix(0.34, z - 0.13, out)], points: [0.15, mix(0, -0.5, out), 0.85], faces: [0.25, -0.85, 0], pole: [-1, 0.1, -0.2] }, left: RESTS }; };
const reaches = <N extends string>(name: N, sex: 0 | 1) => Object.fromEntries(REACHES.map((_, i) => [`${name}${i}`, { sex, long: LONG.reach0, rate: 8, at: reach(i) }])) as Record<`${N}${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`, Routine>;

/** How many poses there are between leaning all the way to the right on a scooter and all the way to the left. It is not played: whoever rides is shown the one that goes with the bend. */
export const BENDS = 13;
/** Both hands on the bar, which turns a little with the bend. */
const bar = (k: number): Pick<Pose, 'right' | 'left'> => {
  const a = k * STEER, tube = 0.43, hand = (side: number): Hand => { const x = side * (BAR.x + 0.005), z = BAR.z - tube, out = x * Math.cos(a) + z * Math.sin(a), far = tube - x * Math.sin(a) + z * Math.cos(a); return { at: [side > 0 ? -out : out, BAR.y + 0.055, far - 0.1], points: [0.12, -0.28, 0.95], faces: [0.05, -1, -0.28], pole: [-0.75, -0.75, -0.25] }; };
  return { right: hand(-1), left: hand(1) };
};
/** `legs` takes the height of an ankle as if it were that of the sole. */
const SOLE = -0.098;
const rides = (t: number): Pose => { const k = t * BENDS / (BENDS - 1) * 2 - 1; return { ...bar(k), lean: [0.05, 0], look: 0.3 * k, roll: -LEAN * k, legs: { hips: [0, DECK - 0.045, -0.05], right: { at: [-0.01, DECK + SOLE, -0.24], turn: 0.2 }, left: { at: [-0.005, DECK + SOLE, 0.06], turn: -0.05 } } }; };
/** Waiting with one foot on the ground. */
const waits = (t: number): Pose => { const sway = Math.sin(t / 4 * TAU); return { ...bar(0), lean: [0.03 + 0.008 * sway, 0.02], look: 0.12 * sway, legs: { hips: [-0.06, -0.012, -0.06], right: { at: [-0.22, SOLE, -0.12], turn: 0.1 }, left: { at: [-0.005, DECK + SOLE, 0.02], turn: -0.05 } } }; };

const ROUTINES = {
  /** On a scooter, for him and for her: in every bend, and waiting. */
  ride: { sex: 1, long: 1, rate: BENDS, at: rides }, coast: { sex: 0, long: 1, rate: BENDS, at: rides }, prop: { sex: 1, long: 4, rate: 3, at: waits }, halt: { sex: 0, long: 4, rate: 3, at: waits },
  /** At the chess tables: thinking, and a hand out to each part of the board, for him and for her. */
  ponder: { sex: 1, long: LONG.ponder, rate: 3, at: think }, study: { sex: 0, long: LONG.ponder, rate: 3, at: think }, ...reaches('reach', 1), ...reaches('shift', 0),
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
  /** Chin on a hand, and the elbow on the other arm. */
  thinker: stood({ bow: 0.16, twist: 0.2, nod: 0.24, right: { at: [-0.05, 1.45, 0.21], points: [0.35, 0.9, -0.15], faces: [0.1, 0.1, -1], pole: [-0.35, -1, 0.5] }, left: { at: [0.06, 1.1, 0.27], points: [0.95, 0.15, 0.1], faces: [0, 0.3, -1], pole: [-0.9, -0.6, 0] } }),
  /** An arrow on the string, drawn back to the cheek. */
  archer: stood({ nod: -0.1, look: 1.05, right: { at: [-0.17, 1.53, 0.1], points: [0.9, 0.1, 0.1], faces: [0.1, 0, -1], pole: [-1, 0.25, -0.2] }, left: { at: [-0.66, 1.53, 0.04], points: [-0.5, 0.85, 0], faces: [-0.95, -0.3, 0], pole: [-0.5, -1, -0.2] },
    legs: { hips: [0, -0.07, 0], face: -0.95, right: { at: [-0.34, 0, -0.06], turn: 0.5 }, left: { at: [-0.34, 0, -0.06], turn: 0.9 } } }),
  /** One arm up high, as if it held a light. */
  liberty: stood({ nod: -0.12, right: { at: [-0.27, 1.93, 0.12], points: [0.2, 0.25, 0.95], faces: [0.95, 0, -0.2], pole: [-1, 0, 0.2] }, left: { at: [-0.2, 1.15, 0.26], points: [0.35, 0.75, 0.35], faces: [0.85, -0.3, -0.5], pole: [-0.8, -0.6, -0.2] }, legs: { hips: [0.02, -0.03, 0], right: { at: [-0.16, 0, 0.12], turn: 0.3 }, left: { at: [-0.14, 0, -0.14], turn: 0.5 } } }),
  /** Both arms bent to show what is in them. */
  strong: stood({ nod: -0.06, look: 0.5, right: { at: [-0.45, 1.72, 0.06], points: [0.75, 0.3, 0.1], faces: [0.2, -0.95, 0], pole: [-1, -0.25, 0] }, left: { at: [-0.45, 1.72, 0.06], points: [0.75, 0.3, 0.1], faces: [0.2, -0.95, 0], pole: [-1, -0.25, 0] }, legs: { hips: [0, -0.06, 0], right: { at: [-0.27, 0, -0.04], turn: 0.5 }, left: { at: [-0.27, 0, -0.04], turn: 0.5 } } }),
  /** An elbow on a ledge that is not there, until it slips off. */
  ledge: { sex: 0, long: LONG.ledge, rate: 10, flat: true, at: t => {
    const on = during(t, 0.2, 5.1, 0.9), slip = during(t, 4.9, 6.8, 0.4), idle = Math.sin(t / LONG.ledge * TAU * 3) * on;
    return { lean: [0.05 + 0.3 * slip, -0.24 * on - 0.3 * slip], nod: 0.25 * slip - 0.05 * on, look: -0.5 * on + 0.9 * slip + 0.1 * idle,
      left: { at: [mix(-0.3, mix(-0.56, -0.5, slip), Math.max(on, slip)), mix(0.98, mix(1.26, 0.92, slip), Math.max(on, slip)), mix(0.08, 0.24, Math.max(on, slip))], points: [0.35, -0.25 - 0.3 * slip, 0.9], faces: [0, -1, -0.2], pole: [-1, mix(-0.5, -0.15, on), -0.3] },
      right: { at: [-0.27 - 0.25 * slip, 0.99 + 0.4 * slip, 0.07 + 0.1 * slip], points: [mix(0.6, -0.6, slip), mix(-0.5, 0.5, slip), 0.4], faces: [0.6, 0.1, -0.6], pole: [-1, 0, -0.5] },
      legs: { hips: [0.11 * on + 0.1 * slip, -0.02 - 0.1 * slip, 0], left: { at: [-0.13 - 0.14 * slip, 0, -0.03], turn: 0.25 }, right: { at: [mix(-0.13, 0.17, on), 0.05 * Math.sin(on * Math.PI), 0.11 * on], turn: 0.2 - 0.3 * on, heel: 0.55 * on } } };
  } },
  /** A balloon on a string that would rather be somewhere else, and takes her along. */
  balloon: { sex: 0, long: LONG.balloon, rate: 10, flat: true, at: t => {
    const held = ease(t, 0, 1.4) * (1 - ease(t, 8.9, 9.9)), tug = during(t, 1.6, 2.6, 0.45) * 0.5, up = ease(t, 2.8, 4.2) * (1 - ease(t, 7, 8.3)), kick = Math.sin(t * 5.2) * up, sway = Math.sin(t * 1.5) * up, high = 0.3 * up + 0.05 * tug, hang = (late: number) => 0.16 * Math.max(0, Math.sin(t * 5.2 + late)) * up;
    return { lean: [-0.06 * up, 0.14 * sway], nod: -0.5 * Math.max(held * 0.6, up), twist: 0.15 * sway,
      right: { at: [mix(-0.28, -0.1, held), mix(0.98, 1.66 + 0.2 * Math.max(tug * 1.4, up) + high, held), mix(0.08, 0.2, held)], points: [mix(0.1, 0.5, held), mix(-1, 0.55, held), 0.4], faces: [0.8, 0, -0.5], pole: [-1, -0.3, 0.1] },
      left: { at: [-0.3 - 0.33 * up - 0.1 * tug, 0.98 + 0.42 * up + 0.1 * kick + high, 0.08], points: [-0.3 - 0.6 * up, -1 + 1.1 * up, 0.25], faces: [0.3, -0.9, 0.2], pole: [-0.5, -0.8, -0.5] },
      legs: { hips: [0.05 * sway, high, 0], right: { at: [-0.11, high * 0.9 + hang(0), -0.04 + 0.2 * kick], turn: 0.25, heel: 0.7 * Math.max(up, tug) }, left: { at: [-0.11, high * 0.9 + hang(Math.PI), -0.04 - 0.2 * kick], turn: 0.25, heel: 0.7 * Math.max(up, tug) } } };
  } },
  /** She finds a flower, smells it, and gives it to you. */
  flower: { sex: 0, long: LONG.flower, rate: 10, flat: true, at: t => {
    const down = during(t, 0.3, 2.3, 0.8), nose = during(t, 2, 4.7, 0.6), give = during(t, 4.5, 7.8, 0.7), sniff = nose * 0.5 * (1 + Math.sin(t * 5)), heart = Math.max(nose, give), rest: Three = [-0.28, 0.98, 0.1];
    const hand: Three = [mix(mix(mix(rest[0], -0.02, nose), -0.1, give), -0.05, down), mix(mix(mix(rest[1], 1.42, nose), 1.3, give), 0.34, down), mix(mix(mix(rest[2], 0.2, nose), 0.58, give), 0.5, down)];
    return { lean: [0.85 * down + 0.16 * give - 0.1 * sniff, 0.05 * give], nod: 0.2 * down + 0.16 * nose - 0.3 * sniff - 0.1 * give, look: 0.15 * give,
      right: { at: hand, points: [mix(0.5, 0.25, give), mix(0.35, 0.3, give) - 1.2 * down, 0.7], faces: [0.8, 0.1, -0.4], pole: [-1, -0.6, -0.1] },
      left: { at: [mix(-0.3, -0.02, heart), mix(0.98, 1.27, heart) - 0.3 * down, mix(0.08, 0.16, heart)], points: [mix(0.1, 0.95, heart), mix(-1, 0.25, heart), 0.1], faces: [mix(0.9, 0, heart), 0, -Math.max(0.2, heart)], pole: [-0.9, -0.6, -0.2] },
      legs: { hips: [0, -0.34 * down - 0.02, -0.2 * down], right: { at: [-0.12, 0, -0.18 * down - 0.02], turn: 0.25, heel: 0.55 * down }, left: { at: [-0.13, 0, 0.14 * Math.max(down, give)], turn: 0.25 } } };
  } },
  /** Three balls that nobody else can see. */
  juggle: { sex: 0, long: LONG.juggle, rate: 15, at: t => {
    const hand = (left: boolean): Hand => { const [x, y, z] = tossing(t, left); return { at: [left ? -x : x, y, z], points: [0.15, 0.25, 0.95], faces: [0.1, 1, -0.2], pole: [-0.6, -1, -0.2] }; }, side = Math.sin(t / LONG.juggle * TAU);
    return { nod: -0.34, look: 0.2 * side, twist: 0.06 * side, lean: [-0.04, 0], right: hand(false), left: hand(true), legs: { hips: [0.03 * side, -0.05 + 0.02 * Math.cos(t / 0.4 * TAU), 0], right: { at: [-0.17, 0, -0.03], turn: 0.35 }, left: { at: [-0.17, 0, -0.03], turn: 0.35 } } };
  } },
  /** The same with real ones. */
  toss: { sex: 1, long: LONG.juggle, rate: 20, at: t => {
    const hand = (left: boolean): Hand => { const [x, y, z] = tossing(t, left); return { at: [left ? -x : x, y, z], points: [0.1, 0.2, 0.95], faces: [0.05, 1, -0.2], pole: [-0.6, -1, -0.3] }; }, side = Math.sin(t / LONG.juggle * TAU);
    return { nod: -0.3, look: 0.08 * side, right: hand(false), left: hand(true), legs: { hips: [0.02 * side, -0.04 + 0.015 * Math.cos(t / TOSS * TAU), 0], right: { at: [-0.16, 0, -0.03], turn: 0.35 }, left: { at: [-0.16, 0, -0.03], turn: 0.35 } } };
  } },
  /** Silk after silk out of a closed hand. */
  silks: { sex: 1, long: LONG.silks, rate: 12, at: t => { const [fist, pull] = pulling(t), far = (fist[0] - pull[0]) / 0.71; return { twist: -0.1 * far, nod: 0.1,
    left: { at: [-fist[0] - 0.02, fist[1], fist[2] - 0.06], points: [0.75, 0.15, 0.6], faces: [0.5, 0.3, -0.8], pole: [-0.9, -0.7, -0.1] }, right: { at: [pull[0] - 0.05, pull[1] - 0.02, pull[2] - 0.05], points: [mix(0.8, -0.2, far), mix(0.1, 0.8, far), 0.5], faces: [mix(0.3, 0.9, far), mix(-0.6, 0, far), -0.5] } }; } },
  /** A bell up high, and a scroll held out of its way. */
  ring: { sex: 1, long: LONG.ring, rate: 12, at: t => { const shake = Math.sin(t / LONG.ring * TAU * 2); return { nod: -0.14, twist: 0.05 * shake, lean: [-0.03, 0.02 * shake],
    right: { at: [-0.36 - 0.07 * shake, 1.77 + 0.02 * Math.abs(shake), 0.2], points: [0.35 - 0.45 * shake, 0.85, 0.3], faces: [0.55, -0.1, -0.5], pole: [-1, -0.35, 0] }, left: { at: [-0.3, 1.05, 0.2], points: [0.1, -0.2, 0.95], faces: [0.95, 0, 0.1], pole: [-0.9, -0.5, -0.4] } }; } },
  /** Reading out loud to a whole square, at arm's length. */
  read: { sex: 1, long: LONG.read, rate: 6, at: t => { const beat = Math.sin(t / LONG.read * TAU * 3), slow = Math.sin(t / LONG.read * TAU); return { nod: 0.12 + 0.06 * beat, look: 0.3 * slow, lean: [-0.05, 0], twist: 0.05 * slow,
    left: { at: [-0.2, 1.13 + 0.015 * beat, 0.43], points: [0.25, 0.7, 0.55], faces: [0.55, 0.1, -0.7], pole: [-0.9, -0.9, -0.1] }, right: { at: [-0.44, 1.02 + 0.04 * beat, 0.16], points: [-0.15, -0.75, 0.6], faces: [0.9, 0, 0.2], pole: [-0.9, -0.3, -0.6] } }; } },
  /** Hands that go round a crystal ball without touching it. */
  gaze: { sex: 0, long: LONG.gaze, rate: 6, flat: true, at: t => { const a = t / LONG.gaze * TAU, hand = (side: 1 | -1): Hand => { const turn = Math.sin(a * 2 + side * 0.6) * 0.5, c = Math.cos(turn), s = Math.sin(turn); return { at: [-0.19 * c - 0.02, 1.13 + 0.12 * s + 0.03 * Math.sin(a * 3), 0.33 + 0.04 * Math.sin(a + side)], points: [0.3, 0.1 + 0.4 * s, 0.9], faces: [c, -s, 0.1], pole: [-1, -0.4, -0.2] }; }; return { lean: [0.16 + 0.03 * Math.sin(a), 0.03 * Math.sin(a)], nod: 0.22 + 0.06 * Math.sin(a * 2), look: 0.06 * Math.sin(a), right: hand(1), left: hand(-1) }; } },
  /** Both arms up, to whoever is up there. */
  spirits: { sex: 0, long: LONG.spirits, rate: 6, flat: true, at: t => { const up = during(t, 0, LONG.spirits, 1.1), a = t * 2.1, hand = (side: number): Hand => ({ at: [mix(-0.22, -0.45 - 0.03 * Math.sin(a + side), up), mix(1.1, 1.78 + 0.05 * Math.sin(a * 1.3 + side), up), mix(0.33, 0.16, up)], points: [mix(0.3, -0.3, up), mix(0.1, 0.9, up), mix(0.9, 0.2, up)], faces: [0.5, 0.1, mix(0.1, 0.8, up)], pole: [-1, -0.4, -0.1] }); return { lean: [mix(0.16, -0.1, up), 0.05 * Math.sin(a * 0.7) * up], nod: mix(0.22, -0.42, up), right: hand(1), left: hand(-1) }; } },
  /** Round and round with a long spoon. */
  stir: { sex: 0, long: LONG.stir, rate: 8, at: t => { const a = t / LONG.stir * TAU * 2; return { nod: 0.24, look: 0.15, lean: [0.08, 0.02 * Math.sin(a)], twist: 0.05 * Math.sin(a), right: { at: [-0.2 + 0.05 * Math.cos(a), 1.3 + 0.01 * Math.sin(a), 0.36 + 0.05 * Math.sin(a)], points: [0.35, -0.75, 0.5], faces: [0.7, 0, -0.5], pole: [-1, 0.1, -0.1] }, left: { at: [-0.3, 1.1, 0.34], points: [0.3, -0.25, 0.9], faces: [0.4, -0.9, 0], pole: [-1, -0.3, -0.2] } }; } },
  /** A heavy pan, shaken with both hands. */
  shake: { sex: 1, long: LONG.shake, rate: 12, at: t => { const jerk = Math.sin(t / LONG.shake * TAU * 4) * during(t, 0.1, 2.1, 0.3), hand: Hand = { at: [-0.22, 1.12 + 0.02 * Math.abs(jerk), 0.4 + 0.05 * jerk], points: [0.25, 0.05, 0.95], faces: [0.6, -0.6, 0], pole: [-1, -0.4, -0.3] }; return { nod: 0.24, lean: [0.08 - 0.03 * jerk, 0], right: hand, left: hand }; } },
  /** Something sweet held out to whoever comes past. */
  offer: { sex: 0, long: LONG.offer, rate: 6, at: t => { const out = during(t, 0.4, 4.6, 0.9), sway = Math.sin(t * 2.1) * out; return { nod: 0.1 - 0.1 * out, look: 0.25 * sway, lean: [0.1 * out, 0], twist: 0.12 * sway, right: { at: [-0.18 + 0.05 * sway, mix(1.12, 1.24, out), mix(0.3, 0.5, out)], points: [0.15, 0.25, 0.95], faces: [0.1, 0.95, -0.2], pole: [-0.8, -0.9, -0.1] }, left: { at: [-0.28, 1.1, 0.34], points: [0.3, -0.25, 0.9], faces: [0.4, -0.9, 0], pole: [-1, -0.3, -0.2] } }; } },
  /** Off the ground, arms out, toes pointing down. */
  lift: { sex: 1, long: LONG.lift, rate: 8, flat: true, at: t => { const up = rising(t) / 0.42, sway = Math.sin(t * 1.3) * up, hand = (side: number): Hand => ({ at: [mix(-0.34, -0.62, up), mix(1.1, 1.38, up) + 0.05 * sway * side, mix(0.25, 0.14, up)], points: [-0.8, 0.25, 0.45], faces: [0.05, mix(0.9, -0.8, up), 0.35] });
    return { nod: -0.16 * up, lean: [-0.05 * up, 0.05 * sway], right: hand(1), left: hand(-1), legs: { hips: [0, 0.1 * up, 0], right: { at: [-0.1, 0.13 * up, -0.03 - 0.16 * up], turn: 0.2, heel: 0.95 * up }, left: { at: [-0.1, 0.08 * up, 0.01 * up], turn: 0.2, heel: 0.8 * up } } }; } },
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
      const row = at + i, { right, left, bow = 0, lean, twist = 0, nod = 0, look = 0, legs, roll } = pose(i / rate);
      // One pose from the recording for all of them: what moves is what we move.
      body.copy(stand[0] + 6, row);
      if (bow || twist) SPINE.forEach((joint, k) => { const above = TOP.filter(one => one >= joint); body.tilt(row, above, turned(bow / 3, twist / 3, 0), waist.clone().setY(waist.y + k * 0.1).setZ(bow * k * 0.05)); });
      if (nod || look) body.tilt(row, HEAD, turned(nod, look, 0), neck);
      if (legs) {
        body.shift(row, [HIPS, ...TOP], vec(legs.hips)); if (lean) body.tilt(row, TOP, turned(lean[0], 0, lean[1]), vec(legs.hips).setY(legs.hips[1] + 0.95));
        for (const [foot, other] of [[legs.right, false], [legs.left, true]] as const) body.step(row, vec(foot.at).setY(foot.at[1] + 0.0995), foot.turn ?? 0, foot.heel ?? 0, other);
        for (const [hand, other] of [[right, false], [left, true]] as const) if (hand) body.bend(row, vec(hand.at), vec(hand.points).normalize(), vec(hand.faces).normalize(), vec(hand.pole ?? [-0.6, -0.9, -0.1]), other);
        if (legs.face) body.tilt(row, ALL, turned(0, legs.face, 0), new T.Vector3()); if (roll) body.tilt(row, ALL, turned(0, 0, roll), new T.Vector3()); continue;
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
