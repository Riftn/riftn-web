import { describe, expect, it } from 'vitest';
import { tvTipsOn } from '@/lib/tv-tips';

describe('tip straight from my TV', () => {
  it('is on until switched off', () => {
    expect(tvTipsOn(undefined)).toBe(true);
    expect(tvTipsOn({ tvTips: 'on' })).toBe(true);
    expect(tvTipsOn({ tvTips: 'off' })).toBe(false);
  });
});
