import { describe, expect, it } from 'vitest';
import type { FaceLandmarks } from '@/lib/studio/face-tracker';
import { making, placing, shapeOf, tooDark, type FaceShape } from './moves';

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

  it('says what to change until one face sits in the middle', () => {
    const face = (x: number, top: number, bottom: number): FaceLandmarks => {
      const p = Array.from({ length: 478 }, () => ({ x, y: (top + bottom) / 2 }));
      p[10] = { x, y: top };
      p[152] = { x, y: bottom };
      return p;
    };
    expect(placing([face(0.5, 0.25, 0.75)])).toBe('ok');
    expect(placing([])).toBe('none');
    expect(placing([face(0.5, 0.25, 0.75), face(0.5, 0.25, 0.75)])).toBe('many');
    expect(placing([face(0.1, 0.25, 0.75)])).toBe('side');
    expect(placing([face(0.5, 0.45, 0.55)])).toBe('far');
    expect(placing([face(0.5, 0.05, 0.95)])).toBe('close');
    expect(Number.isFinite(shapeOf(face(0.5, 0.25, 0.75)).eyesOpen)).toBe(true);
  });

  it('calls a room dark, not a person', () => {
    const picture = (bright: number) => new Uint8ClampedArray(Array.from({ length: 100 }, (_, i) => (i < bright ? [120, 110, 100, 255] : [25, 20, 18, 255])).flat());
    expect(tooDark(picture(0))).toBe(true);
    // A dark face filling most of a lit room.
    expect(tooDark(picture(30))).toBe(false);
  });
});
