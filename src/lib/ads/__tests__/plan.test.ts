import { describe, expect, it } from 'vitest';
import { budgetUsd, spreadBudget, viewsFor } from '../plan';

describe('ad prices', () => {
  it('sells 1,000 views for $10, rounded down', () => {
    expect(viewsFor(10)).toBe(1000);
    expect(viewsFor(70)).toBe(7000);
    expect(viewsFor(0.019)).toBe(1);
  });
  it('takes whole dollars only', () => {
    expect(budgetUsd('100')).toBe(100);
    for (const budget of ['0', '10000', '-5', '1.1', '1e3', '', null]) expect(budgetUsd(budget)).toBeNull();
  });
  it('spreads a budget without changing its total', () => {
    expect(spreadBudget(100)).toEqual({ days: 10, daily: 10 });
    expect(spreadBudget(3)).toEqual({ days: 3, daily: 1 });
    expect(spreadBudget(25).daily * 10).toBe(25);
  });
});
