import { describe, expect, it } from 'vitest';
import { isChristmasDay } from './christmas-day';

describe('isChristmasDay', () => {
  it('shows the Christmas logo for the whole local 25th only', () => {
    expect(isChristmasDay(new Date(2026, 11, 24, 23, 59, 59, 999))).toBe(false);
    expect(isChristmasDay(new Date(2026, 11, 25))).toBe(true);
    expect(isChristmasDay(new Date(2026, 11, 25, 23, 59, 59, 999))).toBe(true);
    expect(isChristmasDay(new Date(2026, 11, 26))).toBe(false);
    expect(isChristmasDay(new Date(2026, 10, 25))).toBe(false);
    expect(isChristmasDay(new Date(2027, 11, 25))).toBe(true);
  });
});
