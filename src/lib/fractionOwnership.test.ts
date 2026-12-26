import { describe, expect, it } from 'vitest';
import { compareFractionOwners, fractionDistribution, fractionOwnership } from './fractionOwnership';

const ownership = (supply: number, ...balances: number[]) =>
  fractionOwnership(balances.map((balance, i) => ({ address: String(i), balance, percentage: 99 })), supply);

describe('fractionOwnership', () => {
  it('uses the unavailable state when balances exceed supply', () => {
    expect(ownership(1000, 700, 400)).toEqual({ holders: [], coverage: 0 });
    expect(ownership(10, 11).holders).toEqual([]);
  });

  it('keeps partial balances and uses the edition supply for each share', () => {
    expect(ownership(10, 6, 1)).toEqual({
      holders: [
        { address: '0', balance: 6, percentage: 60 },
        { address: '1', balance: 1, percentage: 10 },
      ],
      coverage: 70,
    });
  });

  it('keeps rounded shares within the total', () => {
    expect(ownership(1000, 505, 495).holders.map(h => h.percentage)).toEqual([50.5, 49.5]);
    expect(ownership(6, 1, 1, 1, 1, 1, 1).holders.reduce((sum, h) => sum + h.percentage, 0)).toBeCloseTo(100);
  });
});

it('orders owners by balance, then displayed name and finally address', () => {
  const owners = [
    { address: 'b', balance: 2, name: 'Zoe' },
    { address: 'd', balance: 2, name: 'amy' },
    { address: 'a', balance: 1, name: 'Abe' },
    { address: 'c', balance: 2, name: 'amy' },
    { address: 'e', balance: 3, name: 'Zoe' },
  ];
  expect(owners.sort(compareFractionOwners).map(row => row.address)).toEqual(['e', 'c', 'd', 'b', 'a']);
});

it('leaves unreported supply visible and uses the same order for segments and owners', () => {
  const { holders } = fractionOwnership([
    { address: 'b', balance: 100 },
    { address: 'c', balance: 500 },
    { address: 'a', balance: 100 },
  ], 1000);
  const owners = holders.map(h => ({ ...h, name: h.address }));
  const rows = fractionDistribution(owners, 1000);
  expect(rows.map(r => [r.address, r.width, r.percentage])).toEqual([
    ['c', '50%', 50], ['a', '10%', 10], ['b', '10%', 10],
  ]);
  expect(new Set(rows.map(r => r.color)).size).toBe(3);
  expect(owners[0].address).toBe('b');
  expect(fractionDistribution([], 1000)).toEqual([]);
});
