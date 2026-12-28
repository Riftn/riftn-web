import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TipperFace } from './TipperFace';
import { GIFT_TIERS } from '@/lib/live/gift-tiers';
import type { GiftCelebration } from './GiftAnimationOverlay';

const gift = (more: Partial<GiftCelebration>): GiftCelebration => ({ id: '1', tier: GIFT_TIERS[0], amount: 1000, ...more });
const face = (more: Partial<GiftCelebration>) => renderToStaticMarkup(<TipperFace item={gift(more)} />);

describe('the face on a tip', () => {
  it('is the sender\'s own picture when they have one', () => {
    expect(face({ username: 'kai', address: '0xabc', avatarUrl: 'avatars/0xabc.jpg' })).toContain('data-tipper-face="picture"');
  });

  it('is the sender\'s letter, never the coin, when they have no picture', () => {
    const html = face({ username: '@kai' });
    expect(html).toContain('data-tipper-face="letter"');
    expect(html).toContain('>K<');
  });

  it('uses the sender\'s real name for their own gift, not "You"', () => {
    expect(face({ username: 'You', faceName: 'Mal' })).toContain('>M<');
  });

  it('keeps the coin for a tip with no name on it', () => {
    expect(face({})).toContain('data-tipper-face="coin"');
  });
});
