import * as T from 'three';
import { at } from './kit';
import { CHEST, HEAD, HIPS, NECK, type Pose, reach, set, sides, SPINE } from './skeleton';

/** Moves worked out joint by joint, on the beat of the celebration song. */
export type Made = 'pogo' | 'floss' | 'robot' | 'wave' | 'pump' | 'shuffle' | 'disco' | 'stretch' | 'think' | 'nod' | 'tap' |
  'hail' | 'bow' | 'clap' | 'shrug' | 'facepalm' | 'laugh' | 'salute' | 'fists' | 'heart' | 'shy' | 'shake' | 'tilt' | 'flex' | 'point' | 'beg' | 'remote' | 'eat' | 'smoke';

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

/** Into a gesture, quickly but not at once. */
const settle = (time: number) => T.MathUtils.smoothstep(time, 0, 0.35);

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
  /** A big hello with one arm. */
  hail(pose, time, seed) {
    const right = Math.round(seed * 10) % 2, sway = Math.sin(time * 8.5) * settle(time);
    pose.hips.set(0, -0.01, 0); body(pose, [0, 0, 0], [-0.03, 0, right ? 0.05 : -0.05], [-0.05, 0, sway * 0.06]);
    const up = at(0.34 + sway * 0.1, 1.86, 0.12), low = at(0.3, 0.96, 0.05);
    place(pose, { hands: right ? [low, up] : [up, low], fists: 0.08 });
  },
  /** Down from the hips, one arm across. */
  bow(pose, time) {
    const k = T.MathUtils.smoothstep(Math.sin(Math.min(1, time / 2.6) * Math.PI), 0, 0.7);
    pose.hips.set(0, -0.03 * k, -0.08 * k); body(pose, [0.25 * k, 0, 0], [0.42 * k, 0, 0], [0.2 * k, 0, 0]);
    place(pose, { hands: [at(0.3, 0.96, 0.05).lerp(at(-0.05, 1.02, 0.3), k), at(0.3, 0.96, 0.05).lerp(at(0.44, 1.02, -0.14), k)], fists: 0.2 });
  },
  clap(pose, time) {
    const gap = 0.02 + Math.abs(Math.sin(time * 9)) * 0.15, bob = Math.abs(Math.sin(time * 4.5));
    pose.hips.set(0, -0.02 - bob * 0.02, 0); body(pose, [0, 0, 0], [0.02, 0, 0], [bob * 0.1 - 0.05, 0, Math.sin(time * 4.5) * 0.06]);
    place(pose, { hands: [at(gap, 1.36, 0.32), at(gap, 1.34, 0.32)], lean: at(0.8, -0.7, 0), fists: 0.02 });
  },
  /** Shoulders up, palms out: who knows. */
  shrug(pose, time) {
    const k = settle(time) * (0.75 + Math.sin(time * 3.2) * 0.25);
    pose.hips.set(0, -0.01, 0); body(pose, [0, 0, 0], [-0.03 * k, 0, 0.03], [0.02, 0, 0.2 * k]);
    place(pose, { hands: [at(0.3, 1, 0.1).lerp(at(0.5, 1.26, 0.24), k), at(0.3, 1, 0.1).lerp(at(0.5, 1.26, 0.24), k)], lean: at(0.3, -1, -0.2), fists: 0.05 });
  },
  facepalm(pose, time) {
    const k = settle(time), sigh = Math.sin(time * 2.2) * 0.03;
    pose.hips.set(0, -0.03 * k, 0); body(pose, [0, 0, 0], [0.1 * k + sigh, 0, 0], [0.3 * k, Math.sin(time * 4) * 0.09 * k, 0]);
    place(pose, { hands: [at(0.3, 1, 0.1).lerp(at(0.02, 1.6, 0.21), k), at(-0.08, 1.2, 0.2)], lean: at(0.6, -0.9, 0.2), fists: 0.1 });
  },
  /** Shoulders shaking, a hand on the belly. */
  laugh(pose, time) {
    const shake = Math.abs(Math.sin(time * 11)), back = Math.sin(time * 1.9) * 0.14;
    pose.hips.set(0, -0.03 - shake * 0.012, 0); body(pose, [0, 0, 0], [back + shake * 0.04, 0, 0], [back * 1.4 - 0.08, 0, shake * 0.04]);
    place(pose, { hands: [at(0.02, 1.13 + shake * 0.015, 0.21), at(0.32, 1.05 + shake * 0.02, 0.18)], lean: at(0.9, -0.4, 0), fists: 0.4 });
  },
  salute(pose, time) {
    const k = settle(time);
    pose.hips.set(0, 0, 0.01); body(pose, [0, 0, 0], [-0.06 * k, 0, 0], [-0.05 * k, 0, 0]);
    place(pose, { hands: [at(0.3, 0.96, 0.05).lerp(at(0.17, 1.72, 0.13), k), at(0.27, 0.92, 0)], lean: at(1, 0.1, 0), fists: 0.02 });
  },
  /** Both fists up and shaken: we did it. */
  fists(pose, time) {
    const hit = Math.abs(Math.sin(time * 7));
    pose.hips.set(0, -0.05 + hit * 0.04, 0); body(pose, [0, 0, 0], [-0.06, Math.sin(time * 3.5) * 0.1, 0], [-0.15 + hit * 0.1, 0, 0]);
    place(pose, { hands: [at(0.32, 1.62 + hit * 0.12, 0.14), at(0.32, 1.62 + hit * 0.12, 0.14)], fists: 1.3 });
  },
  /** Both hands on the heart. */
  heart(pose, time) {
    const k = settle(time), beat = Math.max(0, Math.sin(time * 5)) ** 4 * 0.03;
    pose.hips.set(Math.sin(time * 1.6) * 0.03, -0.01, 0); body(pose, [0, 0, 0], [0.02, 0, Math.sin(time * 1.6) * 0.05], [0.1 * k, 0, 0.12 * k]);
    place(pose, { hands: [at(0.3, 1, 0.1).lerp(at(0.02, 1.38, 0.2 + beat), k), at(0.3, 1, 0.1).lerp(at(-0.01, 1.33, 0.23 + beat), k)], lean: at(0.8, -0.8, 0.1), fists: 0.1 });
  },
  /** Hands behind the back, a look at the floor and a toe that turns. */
  shy(pose, time) {
    const sway = Math.sin(time * 2.4);
    pose.hips.set(sway * 0.05, -0.02, 0); body(pose, [0, sway * 0.18, 0], [0.04, sway * 0.12, 0], [0.24, sway * -0.24, 0.1]);
    place(pose, { hands: [at(0.06, 0.98, -0.2), at(0.06, 0.96, -0.2)], feet: [at(0.12, 0.08, 0.02), at(0.13 + sway * 0.03, 0.09, 0.12)], lean: at(1, -0.2, -0.4), fists: 0.5 });
  },
  /** A slow no, one finger along with it. */
  shake(pose, time) {
    const no = Math.sin(time * 5.2) * settle(time);
    pose.hips.set(0.02, -0.01, 0); body(pose, [0, 0, 0], [0, no * -0.08, 0], [0.02, no * 0.42, 0]);
    place(pose, { hands: [at(0.24 + no * 0.06, 1.5, 0.28), at(0.24, 1.02, 0.06)], lean: at(0.6, -1, 0), fists: 1.3 }); pose.fingers[1] = 0;
  },
  /** The head to one side, then the other: hm? */
  tilt(pose, time) {
    const lean = Math.sin(time * 1.7);
    pose.hips.set(lean * 0.02, -0.01, 0); body(pose, [0, 0, 0], [0.06, 0, lean * 0.05], [0.04, 0, lean * 0.42]);
    place(pose, { hands: [at(0.2, 1.05, 0.2), at(0.2, 1.04, 0.2)], lean: at(0.9, -0.6, -0.2), fists: 0.4 });
  },
  /** Both arms up and bent, one after the other. */
  flex(pose, time) {
    const side = Math.sin(time * 2.6), squeeze = Math.abs(side) * 0.05;
    pose.hips.set(side * 0.04, -0.03, 0); body(pose, [0, 0, 0], [-0.05, side * 0.2, side * 0.08], [0, side * 0.6, 0]);
    place(pose, { hands: [at(0.36 - squeeze, 1.68, 0.08), at(0.36 - squeeze, 1.68, 0.08)], lean: at(1, 0, -0.1), fists: 1.3 });
  },
  /** You there. */
  point(pose, time, seed) {
    const right = Math.round(seed * 10) % 2, jab = Math.max(0, Math.sin(time * 5)) * 0.06 * settle(time);
    pose.hips.set(right ? -0.02 : 0.02, -0.02, 0); body(pose, [0, 0, 0], [0.04, right ? 0.16 : -0.16, 0], [0, right ? -0.1 : 0.1, 0.05]);
    const out = at(0.12, 1.42, 0.48 + jab), hip = at(0.24, 1, 0.03);
    place(pose, { hands: right ? [hip, out] : [out, hip], lean: at(0.8, -0.6, 0), fists: 1.2 }); pose.fingers[right * 5 + 1] = 0;
  },
  /** Knees bent, hands folded under the chin: please, please, please. */
  beg(pose, time) {
    const k = settle(time), plead = Math.abs(Math.sin(time * 6)), sway = Math.sin(time * 1.7);
    pose.hips.set(sway * 0.02, -0.09 * k + plead * 0.025, 0.02); body(pose, [0.06, sway * 0.08, 0], [0.1 * k, 0, sway * 0.05], [-0.16 * k, 0, sway * 0.14]);
    const fold = (y: number) => at(0.025, y + plead * 0.03, 0.27);
    place(pose, { hands: [at(0.3, 1, 0.1).lerp(fold(1.42), k), at(0.3, 1, 0.1).lerp(fold(1.4), k)], lean: at(0.8, -0.8, 0), fists: 1 });
  },
  /** An arm stretched out at the screen, and a thumb that presses until it works. */
  remote(pose, time) {
    const k = settle(time), press = Math.max(0, Math.sin(time * 7)) * 0.02 * k;
    pose.hips.set(0.02, -0.01, 0); body(pose, [0, 0, 0], [-0.05 * k, -0.16 * k, 0], [-0.16 * k, 0, 0.03]);
    place(pose, { hands: [at(0.3, 1, 0.1).lerp(at(0.13, 1.6, 0.47 + press), k), at(0.25, 1, -0.02)], lean: at(0.9, -0.5, 0), fists: 0.9 });
  },
  /** From the bowl to the mouth, and a good chew. */
  eat(pose, time, seed) {
    const t = (time + seed) % 4.6, up = T.MathUtils.smoothstep(t, 0.7, 1.5) * (1 - T.MathUtils.smoothstep(t, 1.9, 2.6)), chew = t > 1.8 ? Math.sin(time * 13) * 0.035 : 0, look = Math.sin(time * 0.5 + seed) * 0.35;
    pose.hips.set(0.02, -0.02, 0); body(pose, [0.04, 0, 0], [0.14 - up * 0.08, look * 0.2, 0.02], [0.18 - up * 0.16 + chew, look * (1 - up), 0]);
    place(pose, { hands: [at(0.05, 1.13, 0.4).lerp(at(0.02, 1.52, 0.21), up), at(0.17, 1.08, 0.3)], lean: at(0.8, -0.7, 0), fists: 0.75 });
  },
  /** A long pull, then the hand comes down and the shoulders with it. */
  smoke(pose, time, seed) {
    const lips = Math.max(1 - T.MathUtils.smoothstep(time, 1.2, 1.9), T.MathUtils.smoothstep(time, 3.8, 4.5)), out = 1 - lips, look = Math.sin(time * 0.6 + seed) * 0.3;
    pose.hips.set(0.05, -0.02, 0); body(pose, [0, 0, 0.05], [-0.04 * out, look * 0.2, -0.05], [-0.1 * out, look * out, 0]);
    place(pose, { hands: [at(0.32, 1.24, 0.24).lerp(at(0.045, 1.53, 0.22), lips), at(0.2, 1.0, 0.1)], lean: at(0.8, -0.8, 0), fists: 0.5 });
    pose.fingers[1] = pose.fingers[2] = 0.12;
  },
};
