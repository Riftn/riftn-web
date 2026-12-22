import { describe, expect, it } from 'vitest';
import { GIFT_TIERS } from './gift-tiers';
// The drawing file the site and the app both play.
import { GIFT_KEYS, GIFT_SECONDS } from '../../../public/gift-show/engine.js';

describe('gift show', () => {
  it('has an animation for every gift on the ladder', () => {
    for (const tier of GIFT_TIERS) expect(GIFT_SECONDS[tier.key], tier.key).toBeGreaterThan(0);
    expect([...GIFT_KEYS].sort()).toEqual(GIFT_TIERS.map(t => t.key).sort());
  });

  it('keeps every animation short', () => {
    for (const key of GIFT_KEYS) expect(GIFT_SECONDS[key]).toBeLessThanOrEqual(9);
  });
});
