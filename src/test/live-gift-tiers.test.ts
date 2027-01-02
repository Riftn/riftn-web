/**
 * The gift ladder is a cross-platform contract, not a local constant.
 *
 * `selectedTier` travels from whichever client sent the gift, through the
 * backend's gift record, out over the `streamer.tip` broadcast, and into the
 * other client's celebration. The match is on the English name, so a rename
 * here is a silent downgrade to Love Heart on every phone in the room — the
 * exact bug this suite exists to catch. The expected names below are copied
 * from dehub-mobile's constants/gift-tiers.ts; if they diverge, one platform
 * stops celebrating properly and nothing fails loudly.
 */
import { describe, it, expect } from 'vitest';
import { GIFT_TIERS, tierFromAmount, tierFromGift } from '@/lib/live/gift-tiers';

/** key -> [min, wire name], as the mobile app has it. */
const MOBILE_LADDER: Array<[string, number, string]> = [
  ['ultimate', 1_000_000, 'Ultimate Celebration'],
  ['gold10', 750_000, 'Golden Screen'],
  ['nice', 690_000, 'Nice'],
  ['iceOut', 600_000, 'Ice Out'],
  ['moon', 500_000, 'To the Moon'],
  ['smokeOut', 420_000, 'Smoke Out'],
  ['party', 300_000, 'Party Celebration'],
  ['supercar', 250_000, 'Supercar'],
  ['spartans', 200_000, 'Spartans Army'],
  ['magicRing', 100_000, 'Magic Ring'],
  ['champagne', 75_000, 'Champagne'],
  ['crown', 50_000, 'Crown'],
  ['bouquet', 25_000, 'Bouquet of Flowers'],
  ['chocolate', 10_000, 'Box of Chocolate'],
  ['applause', 2_000, 'Applause'],
  ['applesauce', 1_500, 'AppleSauce'],
  ['heart', 1_000, 'Love Heart'],
  ['rocket', 900, 'Rockets'],
  ['posy', 800, 'Butterfly'],
  ['clover', 700, 'Clovers'],
  ['planet', 600, 'Planets'],
  ['earth', 500, 'Earth'],
  ['maple', 400, 'Maple Leaves'],
  ['star', 300, 'Stars'],
  ['wave', 200, 'Waves'],
  ['rose', 100, 'Roses'],
];

describe('live gift tiers', () => {
  it('matches the mobile ladder key for key, amount for amount, name for name', () => {
    expect(GIFT_TIERS.map((t) => [t.key, t.min, t.name])).toEqual(MOBILE_LADDER);
  });

  it('puts an amount on the rung it bought, not the one above it', () => {
    expect(tierFromAmount(100).key).toBe('rose');
    expect(tierFromAmount(299).key).toBe('wave');
    expect(tierFromAmount(999).key).toBe('rocket');
    expect(tierFromAmount(1_000).key).toBe('heart');
    expect(tierFromAmount(1_999).key).toBe('heart');
    expect(tierFromAmount(9_999).key).toBe('applause');
    expect(tierFromAmount(10_000).key).toBe('chocolate');
    expect(tierFromAmount(74_999).key).toBe('crown');
    expect(tierFromAmount(75_000).key).toBe('champagne');
    expect(tierFromAmount(250_000).key).toBe('supercar');
    expect(tierFromAmount(419_999).key).toBe('party');
    expect(tierFromAmount(499_999).key).toBe('smokeOut');
    expect(tierFromAmount(500_000).key).toBe('moon');
    expect(tierFromAmount(600_000).key).toBe('iceOut');
    expect(tierFromAmount(690_000).key).toBe('nice');
    expect(tierFromAmount(750_000).key).toBe('gold10');
    expect(tierFromAmount(5_000_000).key).toBe('ultimate');
  });

  it('still celebrates a gift below the bottom rung', () => {
    // Any amount can be typed, and a paid gift that plays
    // nothing reads as a broken app rather than a cheap tip.
    expect(tierFromAmount(1).key).toBe('rose');
    expect(tierFromAmount(0).key).toBe('rose');
  });

  it('trusts the tier the sender paid for over the amount', () => {
    // Web sends arbitrary amounts. 900,000 bought as a Golden Screen must
    // play as one instead of following the amount.
    expect(tierFromGift({ amount: 900_000, selectedTier: 'Golden Screen' }).key).toBe('gold10');
  });

  it('still knows a gift by the name it was sold under before', () => {
    expect(tierFromGift({ amount: 900_000, selectedTier: 'Golden Screen (10s)' }).key).toBe('gold10');
    // The gift this name belonged to is gone: its amount decides.
    expect(tierFromGift({ amount: 500_000, selectedTier: 'Golden Screen (3s)' }).key).toBe('moon');
  });

  it('falls back to the amount when the record carries no tier', () => {
    // Every gift web sent before this existed, and mobile's older records.
    expect(tierFromGift({ amount: 300_000 }).key).toBe('party');
    expect(tierFromGift({ amount: 60_000, selectedTier: 'Something Else' }).key).toBe('crown');
  });

  it('still knows a butterfly sent while it was a small bouquet, apart from the big one', () => {
    expect(tierFromGift({ selectedTier: 'Bouquet' }).key).toBe('posy');
    expect(tierFromGift({ amount: 800, selectedTier: 'Butterfly' }).key).toBe('posy');
    expect(tierFromGift({ amount: 25_000, selectedTier: 'Bouquet of Flowers' }).key).toBe('bouquet');
  });

  it('keeps the clover at 700, and an applause sent while it cost 700', () => {
    expect(tierFromGift({ amount: 700, selectedTier: 'Clovers' }).key).toBe('clover');
    expect(tierFromGift({ amount: 700, selectedTier: 'Applause' }).key).toBe('applause');
  });

  it('marks everything under 1,000 as small, and nothing else', () => {
    for (const tier of GIFT_TIERS) expect(!!tier.small, tier.key).toBe(tier.min < 1_000);
  });

  it('gives every tier an emoji and a non-zero duration', () => {
    for (const tier of GIFT_TIERS) {
      expect(tier.emoji.length).toBeGreaterThan(0);
      expect(tier.durationMs).toBeGreaterThan(0);
    }
  });
});
