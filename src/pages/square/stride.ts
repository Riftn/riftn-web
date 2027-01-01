import * as T from 'three';

/**
 * The run was recorded from somebody who jogs, while people here go about twice
 * as fast, so their feet slid over the stones. Each leg gets a longer swing
 * from the hip, and the whole body comes down until the feet touch the ground.
 */
type Span = [from: number, count: number, rate: number, speed: number];
/** Thigh, shin, foot and toes, left and right, and where hip and ankle are before anybody moves. Women first. */
const LEGS = [[13, 14, 15, 16], [24, 25, 26, 27]];
const HIPS = [[0.081, 0.891, -0.023], [0.085, 0.885, -0.005]], ANKLES = [[0.1185, 0.0995, -0.063], [0.12, 0.1, -0.01]];
/** What of a shoe can touch the ground: the heel, and the ball of the foot, which goes with the toes. */
const SOLE: [joint: number, x: number, z: number][] = [[2, 0.12, -0.07], [2, 0.14, 0.05], [3, 0.15, 0.1]];
/** How much further a leg swings than it was recorded, women and men, and how much of that the foot makes up for. */
const LONGER = [1.75, 1.65], LEVEL = 0.75;

const read = (poses: Float32Array, o: number, tall: number) => ({ q: new T.Quaternion().fromArray(poses, o).normalize(), t: new T.Vector3().fromArray(poses, o + 4).multiplyScalar(tall) });

/** How fast a move travels when no foot slides: how quickly the feet go back while they are down. */
export function grip(poses: Float32Array, joints: number, tall: number, [from, count, rate]: Span) {
  const spots = LEGS.flatMap((leg, side) => SOLE.map(([joint, x, z]) => Array.from({ length: count }, (_, i) => { const { q, t } = read(poses, ((from + i) * joints + leg[joint]) * 8, tall); return new T.Vector3(side ? -x : x, 0, z).applyQuaternion(q).add(t); })));
  const lowest = Math.min(...spots.flat().map(({ y }) => y)), speeds: number[] = [];
  for (const spot of spots) spot.forEach((at, i) => { const next = spot[(i + 1) % count], gone = (at.z - next.z) * rate; if (Math.max(at.y, next.y) < lowest + 0.03 && gone > 0) speeds.push(gone); });
  speeds.sort((a, b) => a - b); return { lowest, speed: speeds[speeds.length >> 1] ?? 0 };
}

/** Makes the steps of a recorded run longer, in place. Tells how fast it travels now. */
export function longer(poses: Float32Array, joints: number, tall: number, sex: 0 | 1, span: Span, by = LONGER[sex]) {
  const [from, count] = span, across = new T.Vector3(1, 0, 0), turn = new T.Quaternion();
  LEGS.forEach((leg, side) => {
    const spot = ([x, y, z]: number[]) => new T.Vector3(side ? -x : x, y, z), hip = spot(HIPS[sex]), ankle = spot(ANKLES[sex]);
    const at = (i: number, k: number) => ((from + i) * joints + leg[k]) * 8, place = (i: number, k: number, p: T.Vector3) => { const { q, t } = read(poses, at(i, k), tall); return p.clone().applyQuaternion(q).add(t); };
    const swing = Array.from({ length: count }, (_, i) => { const a = place(i, 0, hip), b = place(i, 2, ankle); return Math.atan2(b.z - a.z, a.y - b.y); }), middle = swing.reduce((sum, one) => sum + one, 0) / count;
    const round = (i: number, which: number[], about: T.Vector3, angle: number) => {
      turn.setFromAxisAngle(across, angle);
      for (const k of which) { const o = at(i, k), { q, t } = read(poses, o, tall); q.premultiply(turn).toArray(poses, o); t.sub(about).applyQuaternion(turn).add(about).divideScalar(tall).toArray(poses, o + 4); }
    };
    swing.forEach((one, i) => { const more = -(one - middle) * (by - 1); round(i, [0, 1, 2, 3], place(i, 0, hip), more); round(i, [2, 3], place(i, 2, ankle), -more * LEVEL); });
  });
  const { lowest, speed } = grip(poses, joints, tall, span);
  for (let i = from * joints; i < (from + count) * joints; i++) poses[i * 8 + 5] -= lowest / tall;
  return speed;
}
