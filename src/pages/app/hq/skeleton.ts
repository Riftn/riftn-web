import * as T from 'three';
import { at } from './kit';

/** Joint, the joint it hangs from, and how far away it sits. The order matches the recordings. */
export const frame: [name: string, parent: number, x: number, y: number, z: number][] = [
  ['hips', -1, 0, 0.92, 0], ['spine', 0, 0, 0.08, 0], ['chest', 1, 0, 0.16, 0], ['neck', 2, 0, 0.27, 0], ['head', 3, 0, 0.09, 0],
  ['clavL', 2, 0.05, 0.2, 0], ['upperL', 5, 0.17, 0, 0], ['lowerL', 6, 0, -0.27, 0], ['handL', 7, 0, -0.25, 0],
  ['clavR', 2, -0.05, 0.2, 0], ['upperR', 9, -0.17, 0, 0], ['lowerR', 10, 0, -0.27, 0], ['handR', 11, 0, -0.25, 0],
  ['thighL', 0, 0.09, -0.03, 0], ['shinL', 13, 0, -0.41, 0], ['footL', 14, 0, -0.4, 0],
  ['thighR', 0, -0.09, -0.03, 0], ['shinR', 16, 0, -0.41, 0], ['footR', 17, 0, -0.4, 0],
];
export const joints = frame.length, places = frame.map(([, , x, y, z]) => at(x, y, z));
export const [HIPS, SPINE, CHEST, NECK, HEAD] = [0, 1, 2, 3, 4];
/** Left is +x, as the figure faces you. */
export const sides = [{ sign: 1, clav: 5, upper: 6, lower: 7, hand: 8, thigh: 13, shin: 14, foot: 15 }, { sign: -1, clav: 9, upper: 10, lower: 11, hand: 12, thigh: 16, shin: 17, foot: 18 }];

export class Pose {
  hips = at();
  turns = frame.map(() => new T.Quaternion());
  /** How bent each finger is: five per hand, thumb first. */
  fingers = new Array<number>(10).fill(0.35);
  copy(from: Pose) { this.hips.copy(from.hips); this.turns.forEach((turn, i) => turn.copy(from.turns[i])); this.fingers = [...from.fingers]; return this; }
  mix(to: Pose, amount: number) {
    this.hips.lerp(to.hips, amount);
    this.turns.forEach((turn, i) => turn.slerp(to.turns[i], amount));
    this.fingers.forEach((bend, i) => { this.fingers[i] = T.MathUtils.lerp(bend, to.fingers[i], amount); });
  }
}

const down = at(0, -1, 0);
/** Where a joint is and how it is turned, measured from the figure's feet. */
function trace(pose: Pose, joint: number): { spot: T.Vector3; turn: T.Quaternion } {
  const parent = frame[joint][1];
  if (parent < 0) return { spot: places[joint].clone().add(pose.hips), turn: pose.turns[joint].clone() };
  const from = trace(pose, parent);
  return { spot: places[joint].clone().applyQuaternion(from.turn).add(from.spot), turn: from.turn.multiply(pose.turns[joint]) };
}
/** Bends a two-part limb so its end lands on `goal`, with the elbow or knee pushed towards `lean`. */
export function reach(pose: Pose, upper: number, lower: number, end: number, goal: T.Vector3, lean: T.Vector3, turned?: T.Quaternion) {
  const base = trace(pose, frame[upper][1]), start = places[upper].clone().applyQuaternion(base.turn).add(base.spot);
  const one = places[lower].length(), two = places[end].length(), line = goal.clone().sub(start), length = T.MathUtils.clamp(line.length(), 0.12, one + two - 0.002);
  line.normalize();
  const side = lean.clone().addScaledVector(line, -lean.dot(line)).normalize();
  const along = (one * one - two * two + length * length) / (2 * length), out = Math.sqrt(Math.max(0, one * one - along * along));
  const bend = line.clone().multiplyScalar(along).addScaledVector(side, out), rest = line.clone().multiplyScalar(length).sub(bend);
  // Keeps the front of the limb facing forward while it points where it must.
  const point = (way: T.Vector3) => new T.Quaternion().setFromUnitVectors(down, way.normalize());
  const first = point(bend), second = point(rest);
  pose.turns[upper].copy(base.turn.clone().invert().multiply(first));
  pose.turns[lower].copy(first.clone().invert().multiply(second));
  if (turned) pose.turns[end].copy(second.invert().multiply(turned));
}
export const spin = new T.Euler();
export const set = (pose: Pose, joint: number, x: number, y: number, z: number) => pose.turns[joint].setFromEuler(spin.set(x, y, z));
