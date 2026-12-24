import * as T from 'three';
import { at } from './kit';
import { CHEST, HEAD, HIPS, NECK, type Pose, reach, set, sides, SPINE } from './skeleton';

/** Moves worked out joint by joint, on the beat of the celebration song. */
export type Made = 'pogo' | 'floss' | 'robot' | 'wave' | 'pump' | 'shuffle' | 'disco' | 'stretch' | 'think' | 'nod' | 'tap';

const BEATS = 123.75 / 60;
/** Slow out, slow in, between -1 and 1, once every two beats. */
const swing = (beat: number) => Math.sin(beat * Math.PI);
const snap = (beat: number) => { const from = Math.floor(beat), t = Math.min(1, (beat - from) * 4); return { step: from, k: t * t * (3 - 2 * t) }; };
const turn = (x: number, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));

type Goals = { hands: [T.Vector3, T.Vector3]; feet?: [T.Vector3, T.Vector3]; lean?: T.Vector3; fists?: number };
/** Puts hands and feet where they should be. The left side comes first, and `x` always points outwards. */
function place(pose: Pose, { hands, feet = [at(0.14, 0.08, 0.02), at(0.14, 0.08, 0.02)], lean, fists = 0.4 }: Goals) {
  sides.forEach(({ sign, clav, upper, lower, hand, thigh, shin, foot }, i) => {
    const out = (goal: T.Vector3) => at(goal.x * sign, goal.y, goal.z);
    set(pose, clav, 0, 0, sign * Math.max(0, hands[i].y - 1.35) * 0.4); set(pose, hand, 0, 0, 0);
    reach(pose, thigh, shin, foot, out(feet[i]), at(sign * 0.3, 0, 1), turn(Math.max(0, feet[i].y - 0.1) * 1.6, sign * 0.24));
    reach(pose, upper, lower, hand, out(hands[i]), out(lean ?? at(0.8, -0.6, -0.3)));
    for (let k = 0; k < 5; k++) pose.fingers[i * 5 + k] = fists;
  });
}
const body = (pose: Pose, hips: [number, number, number], chest: [number, number, number], head: [number, number, number]) => {
  set(pose, HIPS, ...hips); set(pose, SPINE, chest[0] * 0.5, chest[1] * 0.4, chest[2] * 0.5); set(pose, CHEST, ...chest);
  set(pose, NECK, head[0] * 0.4, head[1] * 0.4, head[2] * 0.4); set(pose, HEAD, head[0] * 0.6, head[1] * 0.6, head[2] * 0.6);
};

export const made: Record<Made, (pose: Pose, time: number, seed: number) => void> = {
  /** Up and down with both fists in the air. */
  pogo(pose, time) {
    const beat = time * BEATS, t = beat % 1, high = 4 * t * (1 - t), side = swing(beat / 2);
    pose.hips.set(side * 0.05, high * 0.2 - 0.09 * (1 - high), 0);
    body(pose, [0.02, side * 0.15, 0], [0.04, 0, side * 0.06], [0.16 - high * 0.3, 0, side * 0.1]);
    const foot = (lag: number) => at(0.13, 0.08 + Math.max(0, high * 0.2 - lag), -0.04 - high * 0.1);
    place(pose, { hands: [at(0.3, 1.76 + high * 0.28, 0.12), at(0.3, 1.76 + high * 0.24, 0.12)], feet: [foot(0), foot(0.03)], fists: 1.2 });
  },
  /** Straight arms swing past the hips, front and back in turn. */
  floss(pose, time) {
    const beat = time * BEATS * 2, side = swing(beat), front = Math.floor(beat / 2) % 2 ? 1 : -1;
    pose.hips.set(side * -0.12, -0.04, 0);
    body(pose, [0, 0, side * 0.16], [0.03, side * 0.1, side * -0.14], [0, side * -0.12, 0]);
    place(pose, { hands: [at(0.1 + side * 0.4, 0.95, front * 0.2), at(0.1 - side * 0.4, 0.95, front * (side > 0 ? 0.2 : -0.2))], lean: at(0.6, -0.2, -0.8), fists: 1.3 });
  },
  /** Stiff, one joint at a time, and proud of it. */
  robot(pose, time, seed) {
    const { step, k } = snap(time * BEATS), was = (n: number) => [[0.42, 1.35, 0.3], [0.44, 1.75, 0.1], [0.42, 1.0, 0.32], [0.62, 1.4, 0.05]][Math.abs(n * 7 + Math.round(seed * 3)) % 4];
    const go = (n: number) => at(...was(n - 1) as [number, number, number]).lerp(at(...was(n) as [number, number, number]), k), look = (n: number) => [-0.6, 0.5, 0, 0.7, -0.3][Math.abs(n) % 5];
    const face = T.MathUtils.lerp(look(step - 1), look(step), k), tilt = T.MathUtils.lerp(step % 2 ? 0.1 : -0.1, step % 2 ? -0.1 : 0.1, k);
    pose.hips.set(tilt * 0.3, -0.02, 0); body(pose, [0, face * 0.3, 0], [0, face * -0.4, tilt], [0, face, 0]);
    place(pose, { hands: [go(step), go(step + 2)], fists: 0.05 });
  },
  /** Both arms over the head, from side to side like a field of reeds. */
  wave(pose, time) {
    const side = swing(time * BEATS / 2);
    pose.hips.set(side * 0.09, -0.03 - Math.abs(side) * 0.02, 0);
    body(pose, [0, 0, side * 0.08], [0, side * 0.12, side * -0.2], [-0.1, side * 0.2, side * -0.1]);
    place(pose, { hands: [at(0.2 + side * 0.34, 1.98 - Math.max(0, side) * 0.1, 0.06), at(0.2 - side * 0.34, 1.98 + Math.min(0, side) * 0.1, 0.06)], fists: 0.08 });
  },
  /** One fist pumps the air, then the other. */
  pump(pose, time) {
    const beat = time * BEATS, i = Math.floor(beat / 4) % 2, hit = Math.abs(swing(beat)), side = i ? -1 : 1;
    pose.hips.set(side * 0.06, -0.05 - hit * 0.03, 0);
    body(pose, [0.04, side * 0.2, 0], [0.05, side * 0.2, side * -0.08], [hit * 0.24 - 0.1, side * 0.1, 0]);
    const up = at(0.24, 1.6 + hit * 0.42, 0.16), low = at(0.34, 1.12 + hit * 0.05, 0.2);
    place(pose, { hands: i ? [low, up] : [up, low], fists: 1.3 });
  },
  /** Quick feet that slide out and back while the arms roll. */
  shuffle(pose, time) {
    const beat = time * BEATS, side = swing(beat), roll = beat * Math.PI * 2;
    pose.hips.set(side * 0.1, -0.08 + Math.abs(side) * 0.04, 0);
    body(pose, [0.06, side * 0.3, 0], [0.06, side * -0.3, side * -0.06], [0.04, side * 0.2, 0]);
    const kick = (x: number) => at(0.12 + Math.max(0, x) * 0.24, 0.08 + Math.max(0, x) * 0.1, Math.max(0, x) * 0.24);
    place(pose, { hands: [at(0.02, 1.24 + Math.sin(roll) * 0.11, 0.3 + Math.cos(roll) * 0.1), at(0.02, 1.24 - Math.sin(roll) * 0.11, 0.3 - Math.cos(roll) * 0.1)], feet: [kick(side), kick(-side)], fists: 1.2 });
  },
  /** A finger to the sky, then down across the body. */
  disco(pose, time) {
    const beat = time * BEATS / 2, { step, k } = snap(beat), up = step % 2 ? 1 - k : k, right = Math.floor(step / 8) % 2;
    pose.hips.set((up - 0.5) * 0.16, -0.05, 0);
    body(pose, [0, (up - 0.5) * 0.5, (up - 0.5) * -0.2], [0, (up - 0.5) * 0.3, (up - 0.5) * 0.2], [-0.25 * up, (up - 0.5) * 0.9, 0]);
    const point = at(-0.3, 0.95, 0.26).lerp(at(0.5, 1.9, 0.1), up), hip = at(0.24, 0.98, 0.04);
    place(pose, { hands: right ? [hip, point] : [point, hip], fists: 1.2 });
    pose.fingers[right * 5 + 1] = 0;
  },
  /** Both arms up and a long, slow bend back. */
  stretch(pose, time) {
    const k = T.MathUtils.smoothstep(Math.sin(Math.min(1, time / 3.4) * Math.PI), 0, 0.7), side = Math.sin(time * 1.5) * k;
    pose.hips.set(0, -0.01, k * 0.02); body(pose, [0, 0, side * 0.04], [-0.14 * k, 0, side * 0.14], [-0.3 * k, 0, side * 0.1]);
    place(pose, { hands: [at(0.22, 1.05, 0.2).lerp(at(0.12, 2.02, -0.02), k), at(0.22, 1.05, 0.2).lerp(at(0.12, 2.0, -0.02), k)], fists: 0.5 });
  },
  /** A hand on the chin, eyes on the ceiling. */
  think(pose, time, seed) {
    const look = Math.sin(time * 1.3 + seed) * 0.3;
    pose.hips.set(0.03, -0.015, 0); body(pose, [0, 0, 0.04], [0.02, look * 0.3, -0.03], [-0.14 + Math.sin(time * 2.1) * 0.05, look, 0.08]);
    place(pose, { hands: [at(0.05, 1.53, 0.17), at(-0.1, 1.2, 0.2)], lean: at(0.5, -0.9, 0.1), fists: 0.8 });
  },
  /** Happy with that line: arms crossed and a big nod. */
  nod(pose, time) {
    const beat = Math.abs(swing(time * 1.1));
    pose.hips.set(-0.03, -0.015, 0); body(pose, [0, 0, -0.03], [-0.03, 0, 0.02], [beat * 0.3 - 0.06, 0, 0]);
    place(pose, { hands: [at(-0.14, 1.24, 0.2), at(-0.13, 1.19, 0.23)], lean: at(0.9, -0.5, 0.2), fists: 0.4 });
  },
  /** Tries it on the phone beside the laptop. */
  tap(pose, time, seed) {
    const right = Math.round(seed * 10) % 2, press = Math.max(0, Math.sin(time * 5)) ** 3, scroll = Math.sin(time * 1.4) * 0.03;
    pose.hips.set(right ? -0.05 : 0.05, -0.03, 0.03); body(pose, [0.05, right ? -0.15 : 0.15, 0], [0.12, right ? -0.2 : 0.2, 0], [0.24, right ? -0.35 : 0.35, 0]);
    const phone = at(0.36, 1.07 + scroll, 0.4 + press * 0.025), key = at(0.13, 1, 0.26);
    place(pose, { hands: right ? [key, phone] : [phone, key], fists: 0.9 }); pose.fingers[right * 5 + 1] = 0.08;
  },
};
