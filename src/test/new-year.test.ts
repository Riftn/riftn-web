import { expect, it } from 'vitest';
import { isNewYear, isNewYearFinale } from '@/lib/new-year';

it('runs from 31 December to the end of 2 January', () => {
  const days: [Date, boolean][] = [
    [new Date(2026, 11, 30, 23, 59), false],
    [new Date(2026, 11, 31), true],
    [new Date(2027, 0, 2, 23, 59), true],
    [new Date(2027, 0, 3), false],
  ];
  for (const [day, on] of days) expect(isNewYear(day)).toBe(on);
});

it('fills the sky for the first half minute of the year only', () => {
  expect(isNewYearFinale(new Date(2026, 11, 31, 23, 59, 59))).toBe(false);
  expect(isNewYearFinale(new Date(2027, 0, 1, 0, 0, 5))).toBe(true);
  expect(isNewYearFinale(new Date(2027, 0, 1, 0, 0, 31))).toBe(false);
});
