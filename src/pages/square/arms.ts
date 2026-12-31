import * as T from 'three';
import { singing } from './sing';

/**
 * Moves nobody recorded, worked out once while the page loads: somebody who
 * just stands there, with one arm bent to film or both round something hot.
 */
type Three = [number, number, number];
type Span = [from: number, count: number, rate: number, speed: number];
/** The right shoulder, elbow, wrist, thumb and first finger of a woman and a man before they move. The left ones are the same in a mirror. */
const arms: Three[][] = [
  [[-0.1721, 1.38, -0.0605], [-0.3589, 1.2098, -0.0628], [-0.5244, 1.063, 0.0306], [-0.5256, 1.044, 0.0704], [-0.5771, 0.994, 0.0661]],
  [[-0.2104, 1.4281, -0.0254], [-0.4161, 1.2299, -0.0192], [-0.5876, 1.0456, 0.0809], [-0.5886, 1.0267, 0.1186], [-0.6464, 0.9765, 0.1112]],
];
/** Where breath comes out, and what goes in. */
export const mouths = [new T.Vector3(0, 1.56, 0.105), new T.Vector3(0, 1.635, 0.125)];
/** A woman's right hip, knee, ankle and the ball of her foot before she moves. */
const leg: Three[] = [[-0.081, 0.891, -0.023], [-0.0895, 0.498, -0.028], [-0.1185, 0.0995, -0.063], [-0.1515, 0.002, 0.069]];
const THIGH = 24, SHIN = 25, FOOT = 26, TOES = 27;
const HEAD = 5, UPPER = 18, LOWER = 19, FINGERS = [21, 22, 23], LEFT = -11;
export const HAND = 20;
const vec = (from: Three) => new T.Vector3(...from), minus = (a: T.Vector3, b: T.Vector3) => a.clone().sub(b);
/** Three directions square to each other: along the first, and as near to the second as that leaves room for. */
const square = (along: T.Vector3, near: T.Vector3) => {
  const x = along.clone().normalize(), y = near.clone().addScaledVector(x, -near.dot(x)).normalize();
  return new T.Matrix4().makeBasis(x, y, x.clone().cross(y));
};
const turn = (from: T.Matrix4, to: T.Matrix4) => new T.Quaternion().setFromRotationMatrix(to.clone().multiply(from.clone().transpose()));
const turnTo = (was: T.Vector3, near: T.Vector3, is: T.Vector3, close: T.Vector3) => turn(square(was, near), square(is, close));
/** The right hand at rest: along the fingers, out of the palm, and out by the thumb. */
export const held = arms.map(arm => {
  const [, , wrist, thumb, finger] = arm.map(vec), along = minus(finger, wrist).normalize(), palm = minus(thumb, wrist).cross(along).normalize();
  return { wrist, along, palm, side: along.clone().cross(palm) };
});

/** Where a guitar hangs on a man who has not moved yet: its middle, the sound hole, and which way are along the neck, up across the strings and out of the front. */
export const GUITAR = (() => {
  const neck = new T.Vector3(0.93, 0.34, 0.13).normalize(), front = new T.Vector3(-0.1, 0.12, 1), up = front.clone().cross(neck).normalize();
  return new T.Matrix4().makeBasis(neck, up, neck.clone().cross(up)).setPosition(-0.03, 1.15, 0.255);
})();
export const CHEST = 3;

/** Reads the poses of one body, and bends its arms. With `flat` the hands are open instead of closed round a phone. */
export function limbs(poses: Float32Array, joints: number, tall: number, sex: 0 | 1, reading: Span, flat = false) {
  const [upper, lower, wrist] = arms[sex].map(vec), { along, palm } = held[sex], long = [upper.distanceTo(lower), lower.distanceTo(wrist)], hinge = minus(lower, upper).cross(minus(wrist, lower));
  const spot = (row: number, joint: number) => (row * joints + joint) * 8;
  const take = (row: number, joint: number, left = false) => {
    const o = spot(row, joint), q = new T.Quaternion().fromArray(poses, o), t = new T.Vector3().fromArray(poses, o + 4).multiplyScalar(tall);
    if (left) { q.set(q.x, -q.y, -q.z, q.w); t.x = -t.x; } return { q, t };
  };
  const put = (row: number, joint: number, q: T.Quaternion, t: T.Vector3, left: boolean) => {
    const o = spot(row, joint + (left ? LEFT : 0)); poses[o] = q.x; poses[o + 1] = left ? -q.y : q.y; poses[o + 2] = left ? -q.z : q.z; poses[o + 3] = q.w;
    poses[o + 4] = (left ? -t.x : t.x) / tall; poses[o + 5] = t.y / tall; poses[o + 6] = t.z / tall;
  };
  /** Turned by `q`, and carrying the point `from` to `to`. */
  const pin = (row: number, joint: number, q: T.Quaternion, from: T.Vector3, to: T.Vector3, left: boolean) => put(row, joint, q, minus(to, from.clone().applyQuaternion(q)), left);
  // The fingers hold on the way they do round a phone that is being read.
  const rest = { q: new T.Quaternion(), t: new T.Vector3() }, grip = flat ? rest : take(reading[0] + 40, HAND), loose = FINGERS.map(joint => flat ? rest : take(reading[0] + 40, joint)), back = grip.q.clone().invert();
  return {
    set: (row: number, joint: number, q: T.Quaternion, t: T.Vector3) => put(row, joint, q, t, false),
    /** Turns a joint and those that go with it about a point of the first. */
    turn(row: number, moved: number[], about: T.Vector3, by: T.Quaternion) {
      const first = take(row, moved[0]), at = about.clone().applyQuaternion(first.q).add(first.t);
      for (const joint of moved) { const { q, t } = take(row, joint); put(row, joint, by.clone().multiply(q), t.sub(at).applyQuaternion(by).add(at), false); }
    },
    joint: (row: number, joint: number) => { const { q, t } = take(row, joint); return new T.Matrix4().compose(t, q, new T.Vector3(1, 1, 1)); },
    copy: (from: number, to: number) => poses.copyWithin(spot(to, 0), spot(from, 0), spot(from + 1, 0)),
    shoulder: (row: number, left = false) => { const body = take(row, UPPER + (left ? LEFT : 0), left); return upper.clone().applyQuaternion(body.q).add(body.t); },
    /** Where a point of the head is. */
    face: (row: number, at: T.Vector3) => { const head = take(row, HEAD); return at.clone().applyQuaternion(head.q).add(head.t); },
    reach: long[0] + long[1],
    /** Turns some of the joints together round one point, the way a waist bends or a whole body leans. */
    tilt(row: number, which: number[], q: T.Quaternion, round: T.Vector3) {
      for (const joint of which) { const one = take(row, joint); put(row, joint, q.clone().multiply(one.q), one.t.sub(round).applyQuaternion(q).add(round), false); }
    },
    /** Moves some of the joints without turning them. */
    shift(row: number, which: number[], by: T.Vector3) { for (const joint of which) { const one = take(row, joint); put(row, joint, one.q, one.t.add(by), false); } },
    /** Puts a foot down where `at` is, on the ground or above it, turned out by `turn` and with the heel lifted by `heel`. The knee follows. All of it as if it were the right one. */
    step(row: number, at: T.Vector3, turn: number, heel: number, left = false) {
      const [hip, knee, ankle, ball] = leg.map(vec), body = take(row, 0, left), top = hip.clone().applyQuaternion(body.q).add(body.t), out = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -turn), flat = out.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), heel));
      const tip = at.clone().add(minus(ball, ankle).setY(ball.y).applyQuaternion(out)), low = tip.clone().sub(minus(ball, ankle).applyQuaternion(flat)), way = minus(low, top), thigh = hip.distanceTo(knee), shin = knee.distanceTo(ankle), far = Math.min(way.length(), (thigh + shin) * 0.998); way.normalize();
      const ahead = new T.Vector3(0, 0, 1).applyQuaternion(out), bent = (thigh ** 2 - shin ** 2 + far * far) / (2 * far), aside = ahead.clone().addScaledVector(way, -ahead.dot(way)).normalize(), end = top.clone().addScaledVector(way, far), bend = top.clone().addScaledVector(way, bent).addScaledVector(aside, Math.sqrt(Math.max(thigh ** 2 - bent * bent, 0)));
      const front = new T.Vector3(0, 0, 1);
      pin(row, THIGH, turnTo(minus(knee, hip), front, minus(bend, top), aside), hip, top, left); pin(row, SHIN, turnTo(minus(ankle, knee), front, minus(end, bend), aside), knee, bend, left);
      pin(row, FOOT, flat, ankle, end, left); const toe = minus(ball, ankle).applyQuaternion(flat).add(end); pin(row, TOES, heel > 0 ? out : flat, ball, toe, left);
    },
    /** Puts the wrist at `hand`, with the fingers along `points` and the palm towards `faces`; the elbow goes to the side of `pole`. All of it as if it were the right arm. */
    bend(row: number, hand: T.Vector3, points: T.Vector3, faces: T.Vector3, pole: T.Vector3, left = false) {
      const shoulder = this.shoulder(row, left), way = minus(hand, shoulder), far = Math.min(way.length(), this.reach * 0.995); way.normalize(); hand = shoulder.clone().addScaledVector(way, far);
      const bent = (long[0] ** 2 - long[1] ** 2 + far * far) / (2 * far); pole = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
      const elbow = shoulder.clone().addScaledVector(way, bent).addScaledVector(pole, Math.sqrt(Math.max(long[0] ** 2 - bent * bent, 0)));
      const bow = minus(elbow, shoulder).cross(minus(hand, elbow)), q = turn(square(along, palm), square(points, faces)), fore = minus(hand, elbow), was = minus(wrist, lower);
      // Half of the wrist's twist belongs to the forearm.
      const twist = turn(square(was, hinge), square(fore, bow)).slerp(turn(square(was, palm), square(fore, faces)), 0.5);
      pin(row, UPPER, turn(square(minus(lower, upper), hinge), square(minus(elbow, shoulder), bow)), upper, shoulder, left);
      pin(row, LOWER, twist, lower, elbow, left); pin(row, HAND, q, wrist, hand, left);
      const at = minus(hand, wrist.clone().applyQuaternion(q));
      FINGERS.forEach((joint, k) => { const turned = q.clone().multiply(back), t = loose[k].t.clone().sub(grip.t).applyQuaternion(turned).add(at); put(row, joint, turned.multiply(loose[k].q), t, left); });
    },
  };
}

/** Writes the poses of someone filming into `poses` from row `at` on, and says where they are. */
export function raise(poses: Float32Array, joints: number, tall: number, sex: 0 | 1, stand: Span, reading: Span, at: number): Span {
  const [first, count, rate] = stand, body = limbs(poses, joints, tall, sex, reading), brow = new T.Vector3(0, arms[sex][0][1] + 0.24, 0.05), pole = new T.Vector3(-0.55, -0.8, 0.15);
  for (let i = 0; i < count; i++) {
    const row = at + i, beat = i / count * Math.PI * 2; body.copy(first + i, row);
    // Up and forward, a little higher and lower as they find the picture.
    const way = new T.Vector3(0.04 + 0.05 * Math.sin(beat), 0.7 + 0.1 * Math.sin(beat + 1) + 0.03 * Math.sin(beat * 3), 0.72).normalize();
    const hand = body.shoulder(row).addScaledVector(way, body.reach * (0.9 + 0.03 * Math.sin(beat * 2))), towards = minus(body.face(row, brow), hand).normalize(), up = new T.Vector3(0.12, 1, 0);
    body.bend(row, hand, up.addScaledVector(towards, -up.dot(towards)).normalize(), towards, pole);
  }
  return [at, count, rate, 0];
}

/** How tall a cup is, how wide in the middle, and where the right hand has it. */
export const CUP = { high: 0.118, wide: 0.04, along: 0.092, palm: 0.054 };
/** The same for someone with both hands round a hot drink, who takes a sip every time round. */
export function sip(poses: Float32Array, joints: number, tall: number, sex: 0 | 1, stand: Span, reading: Span, at: number): Span {
  const [first, count, rate] = stand, body = limbs(poses, joints, tall, sex, reading), pole = new T.Vector3(-0.5, -1, -0.15), ease = T.MathUtils.smootherstep;
  for (let i = 0; i < count; i++) {
    const row = at + i, t = i / count, beat = t * Math.PI * 2; body.copy(first + i, row);
    const drink = ease(t, 0.52, 0.6) * (1 - ease(t, 0.72, 0.81)), lean = 0.12 + drink * (0.62 + 0.18 * ease(t, 0.61, 0.68)), up = new T.Vector3(0, Math.cos(lean), -Math.sin(lean)), out = new T.Vector3(0, Math.sin(lean), Math.cos(lean));
    const rest = body.shoulder(row).lerp(body.shoulder(row, true).multiply(new T.Vector3(-1, 1, 1)), 0.5).add(new T.Vector3(0.012 * Math.sin(beat), -0.215 + 0.012 * Math.sin(beat * 2 + 1), 0.315 + 0.01 * Math.sin(beat)));
    // The near side of the rim goes to the lips.
    const cup = rest.lerp(body.face(row, mouths[sex]).addScaledVector(up, -CUP.high / 2).addScaledVector(out, CUP.wide + 0.004), drink);
    for (const left of [false, true]) {
      const points = new T.Vector3(left ? 0.62 : 0.42, 0, 0.9).normalize(), faces = new T.Vector3(points.z, 0, -points.x), tilt = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), up); points.applyQuaternion(tilt); faces.applyQuaternion(tilt);
      const hand = cup.clone(); if (left) hand.x = -hand.x;
      body.bend(row, hand.addScaledVector(points, -CUP.along).addScaledVector(faces, -CUP.palm).addScaledVector(up, left ? -0.022 : -0.004), points, faces, pole, left);
    }
  }
  return [at, count, rate, 0];
}

/** How many poses it takes to play a guitar round once, and how many a second: twenty eight beats, a stroke down and one up on each. And the same for having a word with people in between. */
export const STRUM = { count: 224, rate: 16, beats: 28 }, BANTER = { count: 112, rate: 8 };
/** The same for a man who sings, or talks to whoever is there, with a guitar on his chest. */
export function strum(poses: Float32Array, joints: number, tall: number, reading: Span, at: number, plays: boolean): Span {
  const { count, rate } = plays ? STRUM : BANTER, body = limbs(poses, joints, tall, 1, reading), song = singing(), way = new T.Vector3(), upright = new T.Quaternion(), ease = T.MathUtils.smootherstep;
  for (let i = 0; i < count; i++) {
    const row = at + i, t = i / count, beat = t * STRUM.beats, from = t * song.length, one = Math.floor(from), a = song[one], b = song[(one + 1) % song.length];
    for (let joint = 0; joint < joints; joint++) body.set(row, joint, a.turns[joint].clone().slerp(b.turns[joint], from - one), a.moves[joint].clone().lerp(b.moves[joint], from - one));
    const held_ = body.joint(row, CHEST).multiply(GUITAR), on = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyMatrix4(held_), along = (x: number, y: number, z: number) => way.set(x, y, z).transformDirection(held_).clone();
    // His right foot keeps time, up between the beats.
    const tap = plays ? Math.max(0, -Math.cos(beat * Math.PI * 2)) : 0; body.turn(row, [26, 27], new T.Vector3(-0.117, 0.02, -0.06), upright.setFromAxisAngle(new T.Vector3(1, 0, 0.26).normalize(), -0.2 * tap));
    // Down on the beat and up after it, a little further on the first of every four.
    const stroke = Math.cos(beat * Math.PI * 2), wide = 0.04 + 0.012 * (Math.floor(beat) % 4 === 0 ? 1 : 0);
    const points = along(0.62, -0.78 + 0.1 * stroke, -0.16), faces = along(-0.1, -0.2, -1);
    if (plays) body.bend(row, on(-0.045, 0.02 + wide * stroke, 0.03).addScaledVector(points, -0.135).addScaledVector(faces, -0.03), points, faces, new T.Vector3(-1, -0.35, -0.1));
    else {
      // The hand rests on the guitar, and goes out to people now and then.
      const wave = (begin: number) => ease(t, begin, begin + 0.06) * (1 - ease(t, begin + 0.13, begin + 0.21)), out = Math.max(wave(0.08), wave(0.4), wave(0.7)), swing = Math.sin(t * Math.PI * 2 * 9) * out;
      const rest = on(-0.1, 0.13, 0.05), open = new T.Vector3(-0.36 + 0.03 * swing, 1.17 + 0.04 * swing, 0.34), direct = along(0.7, -0.55, -0.1).lerp(new T.Vector3(-0.35, 0.3, 0.9), out).normalize(), palm = along(-0.1, -0.2, -1).lerp(new T.Vector3(0.3, 0.9, -0.2), out).normalize();
      body.bend(row, rest.addScaledVector(direct, -0.12 * (1 - out)).lerp(open, out), direct, palm, new T.Vector3(-1, -0.5, -0.1));
    }
    // Four chords, and the hand slides from one to the next.
    const chords = [0.4, 0.33, 0.37, 0.29], bars = plays ? 7 : 1, bar = Math.floor(t * bars), slide = plays ? ease(t * bars - bar, 0.88, 1) : 0, x = T.MathUtils.lerp(chords[bar % 4], chords[(bar + 1) % bars % 4], slide);
    const up = along(-0.12, 0.5, 0.86), in_ = along(0, 0.86, -0.5), hand = on(x, -0.036, 0).addScaledVector(up, -0.075).addScaledVector(in_, -0.018), mirror = (v: T.Vector3) => v.setX(-v.x);
    body.bend(row, mirror(hand), mirror(up), mirror(in_), new T.Vector3(-0.35, -1, 0.05), true);
  }
  return [at, count, rate, 0];
}
