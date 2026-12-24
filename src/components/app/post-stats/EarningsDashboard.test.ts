import { describe, expect, it } from 'vitest';
import { SAMPLE_POST_STATS } from './sample-stats';
import { earningsForRange, fmtTokens } from './EarningsDashboard';

describe('earningsForRange', () => {
  const e = SAMPLE_POST_STATS.earnings!;
  it('uses the all-time totals for All time', () => {
    expect(earningsForRange(e, 'all')).toEqual(e.totals);
  });
  it('adds up the last days for a range and nets fees and holder payouts off', () => {
    const r = earningsForRange(e, '7');
    expect(r.tips).toBe(6200);
    expect(r.gross).toBe(9500);
    expect(r.net).toBe(9500 - 475 - 2200);
  });
  it('keeps money exact', () => {
    expect(fmtTokens(1234567.891)).toBe((1234567.89).toLocaleString(undefined, { maximumFractionDigits: 2 }));
  });
});
