import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { desks } from './floor';
import { counts, newYear, recordings, wishes } from './new-year';

const at = (...when: [number, number, number, number?, number?, number?]) => new Date(...when).getTime();

it('runs from the 31st to the end of 2 January on the visitor\'s own clock', () => {
  expect(newYear(at(2026, 11, 30, 23, 59))).toBeUndefined();
  expect(newYear(at(2026, 11, 31, 23, 59, 50))).toEqual({ year: 2027, since: -10000 });
  expect(newYear(at(2027, 0, 1))).toEqual({ year: 2027, since: 0 });
  expect(newYear(at(2027, 0, 2, 23, 59))?.year).toBe(2027);
  expect(newYear(at(2027, 0, 3))).toBeUndefined();
  expect(newYear(at(2027, 11, 31))?.year).toBe(2028);
});
it('can be looked at early, or left out', () => {
  expect(newYear(Date.now(), 60)!.since).toBeLessThan(0);
  expect(newYear(at(2027, 0, 1), 0)).toBeUndefined();
});
it('has a recording for every wish and every second', () => {
  expect(wishes).toHaveLength(desks.length);
  expect(Object.keys(counts)).toHaveLength(10);
  for (const file of recordings) expect(existsSync('public' + file), file).toBe(true);
});
