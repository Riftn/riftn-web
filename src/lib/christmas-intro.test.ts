import { describe, expect, it } from 'vitest';
import { christmasIntroPlan, isDecember } from './christmas-intro';

describe('Christmas intro on the local calendar', () => {
  it('keeps the countdown on the spiral until Christmas Eve', () => {
    expect(christmasIntroPlan(new Date(2026, 11, 23, 23, 59))).toEqual({ scene: 'golden-spiral', countdown: true });
  });

  it('flies only on the 24th, from midnight through the end of the day', () => {
    for (const hour of [0, 23]) {
      expect(christmasIntroPlan(new Date(2026, 11, 24, hour))).toEqual({ scene: 'midnight-flyby', countdown: true });
    }
  });

  it('returns to the spiral with the holiday greeting from Christmas Day', () => {
    for (const day of [25, 31]) {
      expect(christmasIntroPlan(new Date(2026, 11, day))).toEqual({ scene: 'golden-spiral', countdown: false });
    }
  });

  it('keeps the intro out of November and January', () => {
    expect(isDecember(new Date(2026, 10, 24))).toBe(false);
    expect(isDecember(new Date(2027, 0, 1))).toBe(false);
  });
});
