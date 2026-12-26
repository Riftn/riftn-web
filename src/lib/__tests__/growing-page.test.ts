import { expect, it } from 'vitest';
import { growingPage } from '@/lib/growing-page';

const limits = (size: number, most: number) => Array.from({ length: 6 }, (_, i) => growingPage(i + 1, size, most).limit);

it('keeps the first two pages small and doubles after that', () => {
  expect(limits(15, 60)).toEqual([15, 15, 30, 60, 60, 60]);
  expect(limits(30, 60)).toEqual([30, 30, 60, 60, 60, 60]);
});

it.each([[15, 60], [30, 60], [10, 80]])('starts every page where the last one ended (%i to %i)', (size, most) => {
  let next = 0;
  for (let n = 1; n <= 12; n += 1) {
    const { page, limit } = growingPage(n, size, most);
    expect(Number.isInteger(page)).toBe(true);
    expect((page - 1) * limit).toBe(next);
    next += limit;
  }
});
