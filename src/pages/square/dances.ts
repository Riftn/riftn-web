import * as T from 'three';
import { open } from './files';

/**
 * Recorded moves besides the crowd's own: dances, and more ways to sit and lie
 * down. The file says once how every joint is turned; here that is fitted to a
 * woman and to a man, and joins the other poses in the same texture.
 */
type Span = [from: number, count: number, rate: number, speed: number];
type Three = [number, number, number];
type Fit = { scale: number; root: Three; turns: number[]; pivots: number[] };
type Head = { rows: number; joints: number; from: number[]; moves: Record<Learnt, [from: number, count: number, rate: number, put: [Three, Three]]>; fits: [Fit, Fit] };

export const DANCES = ['ymca', 'arms', 'rider', 'chicken', 'shuffle', 'robot', 'swing', 'spooky', 'salsa', 'house', 'twist', 'kicks', 'charleston'] as const;
/** Dances that do not end where they begin, so they are only for a stage that knows when to stop. */
export const SHOWN = ['footwork', 'jive', 'zombie', 'bounce', 'waves', 'tut', 'locking', 'moonwalk', 'machine', 'shimsham', 'spins', 'boogaloo'] as const;
/** For the mime, who does it all without the thing itself. */
export const MIMED = ['typing', 'piano', 'drink', 'driving', 'button', 'lever', 'violin', 'fishing'] as const;
/** On a bench, on the ground, and flat on it. */
export const BENCHED = ['crossed', 'chat'] as const, DOWN = ['ground', 'back'] as const, LYING = ['stars', 'side'] as const;
export type Learnt = typeof DANCES[number] | typeof SHOWN[number] | typeof MIMED[number] | typeof BENCHED[number] | typeof DOWN[number] | typeof LYING[number];

/** Opens the file. `rows` is how many poses it adds, for the two bodies together. */
export function lessons(data: ArrayBuffer) {
  const { head, part } = open<Head>(data), { rows, joints, from, moves, fits } = head, wide = joints * 4 + 3, size = rows * wide, bytes = part([0, size * 2]);
  return {
    rows: rows * 2,
    /** Writes the poses from row `at` on. Tells where each move is, for a woman and for a man. */
    learn(poses: Float32Array, tall: number, at: number): Record<Learnt, Span>[] {
      // Column by column, every number is a step from the one before.
      const told = new Int16Array(size);
      for (let c = 0; c < wide; c++) for (let i = 0, sum = 0; i < rows; i++) { const o = c * rows + i, step = bytes[o] | bytes[o + size] << 8; told[i * wide + c] = sum += step >>> 1 ^ -(step & 1); }
      const q = new T.Quaternion(), hung = new T.Vector3(), pin = new T.Vector3();
      return fits.map(({ scale, root, turns, pivots }, sex) => {
        const first = at + sex * rows, fit = Array.from({ length: joints }, (_, j) => new T.Quaternion().fromArray(turns, j * 4)), spans = {} as Record<Learnt, Span>;
        for (const [name, [start, count, rate, put]] of Object.entries(moves) as [Learnt, Head['moves'][Learnt]][]) {
          spans[name] = [first + start, count, rate, 0];
          for (let i = start; i < start + count; i++) for (let j = 0; j < joints; j++) {
            const read = i * wide, o = ((first + i) * joints + j) * 8, up = ((first + i) * joints + from[j]) * 8;
            // Every joint hangs from the one before it, by the point they share.
            if (j) hung.fromArray(pivots, j * 3).applyQuaternion(q.fromArray(poses, up)).add(pin.fromArray(poses, up + 4).multiplyScalar(tall));
            else hung.fromArray(told, read + joints * 4).multiplyScalar(scale).add(pin.fromArray(root)).add(pin.fromArray(put[sex]));
            q.fromArray(told, read + j * 4).normalize().multiply(fit[j]).toArray(poses, o);
            hung.sub(pin.fromArray(j ? pivots : root, j * 3).applyQuaternion(q)).divideScalar(tall).toArray(poses, o + 4);
          }
        }
        return spans;
      });
    },
  };
}
