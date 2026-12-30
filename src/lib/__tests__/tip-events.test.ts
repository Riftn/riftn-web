import { describe, it, expect } from 'vitest';
import { addTipAmount } from '../tip-events';

describe('tip counter after a tip lands', () => {
  it('adds the tip to the cached total', () => {
    expect(addTipAmount(0, 1000)).toBe(1000);
    expect(addTipAmount(2500, 1000)).toBe(3500);
  });

  it('starts from zero when nothing is cached yet', () => {
    expect(addTipAmount(undefined, 1000)).toBe(1000);
  });

  it('ignores an amount that is missing, zero or negative', () => {
    expect(addTipAmount(700, Number(undefined))).toBe(700);
    expect(addTipAmount(700, 0)).toBe(700);
    expect(addTipAmount(700, -5)).toBe(700);
  });
});
