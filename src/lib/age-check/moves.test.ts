import { describe, expect, it } from 'vitest';
import type { FaceLandmarks } from '@/lib/studio/face-tracker';
import { framed, making, shapeOf, type FaceShape } from './moves';

const rest: FaceShape = { mouthOpen: 0.01, mouthWide: 0.36, eyesOpen: 0.3, noseHeight: 0.55 };

describe('age check moves', () => {
  it.each([
    ['smile', { mouthWide: 0.45 }],
    ['open_mouth', { mouthOpen: 0.2 }],
    ['close_eyes', { eyesOpen: 0.08 }],
    ['look_up', { noseHeight: 0.42 }],
  ] as const)('sees %s, and not on a face at rest', (move, change) => {
    expect(making(move, { ...rest, ...change }, rest)).toBe(true);
    expect(making(move, rest, rest)).toBe(false);
  });

  it('wants exactly one face, in the middle, close enough', () => {
    const face = (x: number, top: number, bottom: number): FaceLandmarks => {
      const p = Array.from({ length: 478 }, () => ({ x, y: (top + bottom) / 2 }));
      p[10] = { x, y: top };
      p[152] = { x, y: bottom };
      return p;
    };
    expect(framed([face(0.5, 0.25, 0.75)])).toBe(true);
    expect(framed([])).toBe(false);
    expect(framed([face(0.5, 0.25, 0.75), face(0.5, 0.25, 0.75)])).toBe(false);
    expect(framed([face(0.1, 0.25, 0.75)])).toBe(false);
    expect(framed([face(0.5, 0.45, 0.55)])).toBe(false);
    expect(Number.isFinite(shapeOf(face(0.5, 0.25, 0.75)).eyesOpen)).toBe(true);
  });
});
