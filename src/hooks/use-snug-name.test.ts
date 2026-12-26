import { expect, it } from 'vitest';
import { snugWidth } from './use-snug-name';

const letters = (n: number) => n * 10;

it('ends a cut name at its dots, not at the edge of the row', () => {
  expect(snugWidth(20, letters, 8, 105)).toBe(98);
  expect(snugWidth(20, letters, 8, 98)).toBe(98);
});

it('never asks for more than the row has', () => {
  expect(snugWidth(20, letters, 8, 12)).toBe(12);
});
