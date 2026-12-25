import { describe, expect, it } from 'vitest';
import { ground, heading, loudness, nearest, REACH, settle } from './ground';
import { BODIES, FACES, myLook, randomLook, wear } from './look';
import { far, near } from './wire';

const corners = [{ x: -2.6, z: -6, s: 1.3, tint: '#fff' }, { x: 15, z: -11, s: 1, tint: '#fff' }];
const pack = (...numbers: number[]) => btoa(String.fromCharCode(...numbers));

describe('the square on the wire', () => {
  it('reads a step: who, where, which way, how fast, and an emote', () => {
    // Person 258 at (0, 1) facing half way round, running, with the third emote.
    const [step] = near(pack(2, 1, 3200 & 255, 3200 >> 8, 3250 & 255, 3250 >> 8, 128, 3 << 2 | 2));
    expect(step).toMatchObject({ n: 258, emote: 3 });
    expect(step.pose.map(value => Math.round(value * 10) / 10)).toEqual([0, 1, 3.2, 2]);
  });
  it('reads rough places, and nothing from an empty packet', () => {
    expect(far(pack(7, 0, 128, 98))).toEqual([{ n: 7, x: 0, z: -15 }]);
    expect(near('')).toEqual([]);
  });
});

describe('the ground', () => {
  it('keeps people off the stages and inside the square', () => {
    const [x, z] = settle(-2.6, -5.5, corners);
    expect(Math.hypot(x + 2.6, z + 6)).toBeCloseTo(3.5 * 1.3);
    const [ox, oz] = settle(90, ground.z, corners);
    expect(ox).toBeLessThan(ground.rx); expect(oz).toBe(ground.z);
  });
  it('knows the nearest corner and how loud it is', () => {
    expect(nearest(14, -8, corners).index).toBe(1);
    expect(loudness(2)).toBe(1); expect(loudness(REACH + 3)).toBe(0);
    expect(loudness(12)).toBeGreaterThan(loudness(15));
  });
  it('turns every corner to the middle', () => { expect(heading({ x: 2.5, z: 0 })).toBe(0); });
});

describe('what you wear', () => {
  it('is always a body and a face we have, and is remembered', () => {
    for (let i = 0; i < 50; i++) {
      const look = randomLook();
      expect(look).toHaveLength(11); expect(look[0]).toBeLessThan(BODIES); expect(look[1]).toBeLessThan(FACES);
    }
    const mine = wear(randomLook());
    expect(myLook()).toEqual(mine);
  });
});
