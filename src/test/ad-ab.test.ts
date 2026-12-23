import { describe, expect, it } from 'vitest';
import { abVersion, abWinner } from '../../supabase/functions/_shared/ad-ab';

const pair = [{ id: 'a1' }, { id: 'b2' }];

describe('ad A/B tests', () => {
  it('splits people about evenly and keeps each person on one version', () => {
    let first = 0;
    for (let i = 0; i < 4000; i++) {
      const viewer = `0x${(i * 7919).toString(16).padStart(40, '0')}`;
      const version = abVersion(pair, viewer);
      expect(abVersion(pair, viewer)).toBe(version);
      if (version.id === 'a1') first++;
    }
    expect(first).toBeGreaterThan(1800);
    expect(first).toBeLessThan(2200);
  });

  it('gives the budget to the higher tap rate, not the most views', () => {
    expect(abWinner(pair, [
      { creative_id: 'a1', impressions: 900, clicks: 9 },
      { creative_id: 'b2', impressions: 100, clicks: 3 },
      { creative_id: 'other', impressions: 10, clicks: 10 },
    ])).toBe('b2');
  });

  it('keeps the first version on a tie and waits until both were seen', () => {
    expect(abWinner(pair, [
      { creative_id: 'a1', impressions: 10, clicks: 0 }, { creative_id: 'b2', impressions: 12, clicks: 0 },
    ])).toBe('a1');
    expect(abWinner(pair, [{ creative_id: 'a1', impressions: 10, clicks: 2 }])).toBeNull();
    expect(abWinner(pair, [])).toBeNull();
  });
});
