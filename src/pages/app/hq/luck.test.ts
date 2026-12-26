import { expect, it } from 'vitest';
import { luck, occasion } from './luck';

it('gives everyone the same celebration, and the next one something else', () => {
  const roll = (from: string) => Array.from({ length: 6 }, luck(from));
  const first = occasion('a1b2', 600000);
  expect(roll(first)).toEqual(roll(occasion('a1b2', 601500)));
  expect(roll(first)).not.toEqual(roll(occasion('a1b2', 640000)));
  for (const value of roll(first)) { expect(value).toBeGreaterThanOrEqual(0); expect(value).toBeLessThan(1); }
});
