import { afterEach, expect, it, vi } from 'vitest';
<<<<<<< origin/main
import { isNewYear, isNewYearFinale, lessMotion } from '@/lib/new-year';
=======
import { isNewYear, isNewYearFinale, lessMotion, stillByDevice } from '@/lib/new-year';
>>>>>>> origin/p7470

afterEach(() => {
  document.documentElement.className = '';
  vi.unstubAllGlobals();
});

it('follows the computer until the person uses the Animations switch', () => {
  const { classList } = document.documentElement;
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(lessMotion()).toBe(true);
  classList.add('motion-chosen');
  expect(lessMotion()).toBe(false);
  classList.replace('motion-chosen', 'reduce-motion');
  expect(lessMotion()).toBe(true);
});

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

it('offers motion only where the device is what holds the show still', () => {
  const { classList } = document.documentElement;
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(stillByDevice()).toBe(true);
  classList.add('reduce-motion');
  expect(stillByDevice()).toBe(false);
  classList.replace('reduce-motion', 'motion-chosen');
  expect(stillByDevice()).toBe(false);
});
