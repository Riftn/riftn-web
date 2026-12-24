import { beforeEach, expect, it } from 'vitest';
import { advance, arrivals, nextWay } from './arrival';

beforeEach(() => localStorage.clear());

it('shows each way in once before starting again', () => {
  expect(Array.from({ length: arrivals.length + 1 }, nextWay)).toEqual([...arrivals, arrivals[0]]);
});

it('never claims more than has loaded, and always finishes', () => {
  let shown = 0;
  for (let i = 0; i < 600; i++) { const next = advance(shown, 0.35, 1 / 60); expect(next).toBeGreaterThanOrEqual(shown); shown = next; }
  expect(shown).toBeLessThanOrEqual(0.35);
  for (let i = 0; i < 90; i++) shown = advance(shown, 1, 1 / 60);
  expect(shown).toBe(1);
});
