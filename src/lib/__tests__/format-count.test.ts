import { describe, expect, it, vi } from 'vitest';
import { formatAffiliateViews, formatCount } from '@/lib/format-count';
import { shortenCounterPlaceholder } from '@/i18n/counter-placeholders';
import { formatCount as feedFormatCount, formatViews, parseFormattedCount } from '@/lib/feed-utils';

describe('formatAffiliateViews', () => {
  it('keeps exact counts for internal language keys and falls back for invalid tags', () => {
    expect(formatAffiliateViews(1017, 'zh_tw')).toBe('1,017');
    expect(formatAffiliateViews(1017, 'de_DE')).toBe('1.017');
    expect(formatAffiliateViews(1017, 'bad_tag_!')).toBe('1,017');
    expect(formatAffiliateViews(1017)).toBe('1,017');
  });
});

describe('formatCount', () => {
  it('initializes the device-locale formatter only on first menu use', async () => {
    vi.resetModules();
    const options = { notation: 'compact', maximumFractionDigits: 1 } as const;
    const expected = new Intl.NumberFormat(undefined, options);
    const numberFormat = vi.spyOn(Intl, 'NumberFormat');
    try {
      const { formatLocalCompactCount } = await import('../format-count');
      expect(numberFormat).not.toHaveBeenCalled();
      for (const n of [0, 999, 12345, 6000000]) {
        expect(formatLocalCompactCount(n)).toBe(expected.format(n));
      }
      expect(numberFormat).toHaveBeenCalledOnce();
      expect(numberFormat).toHaveBeenCalledWith(undefined, options);
    } finally {
      numberFormat.mockRestore();
    }
  });

  it('only constructs the formatter when a count needs compact units', async () => {
    vi.resetModules();
    const numberFormat = vi.spyOn(Intl, 'NumberFormat');
    try {
      const { formatCount: format } = await import('../format-count');
      expect(format(999)).toBe('999');
      expect(format('1.2K')).toBe('1.2K');
      expect(numberFormat).not.toHaveBeenCalled();
      expect(format(1000)).toBe('1K');
      expect(format(1200)).toBe('1.2K');
      expect(numberFormat).toHaveBeenCalledOnce();
    } finally {
      numberFormat.mockRestore();
    }
  });

  it('keeps small counts whole', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(40)).toBe('40');
    expect(formatCount(999)).toBe('999');
  });

  it('shortens big counts', () => {
    expect(formatCount(1000)).toBe('1K');
    expect(formatCount(1200)).toBe('1.2K');
    expect(formatCount(15420)).toBe('15.4K');
    expect(formatCount(999_950)).toBe('1M');
    expect(formatCount(3_400_000)).toBe('3.4M');
    expect(formatCount(2_500_000_000)).toBe('2.5B');
  });

  it('reads numbers passed as text and leaves short text alone', () => {
    expect(formatCount('1200')).toBe('1.2K');
    expect(formatCount('1,200')).toBe('1.2K');
    expect(formatCount('1.2K')).toBe('1.2K');
    expect(formatCount(null)).toBe('0');
  });

  it('is what the feed helpers use, and reads back', () => {
    expect(feedFormatCount(1200)).toBe('1.2K');
    expect(formatViews(1200)).toBe('1.2K views');
    expect(parseFormattedCount(formatCount(2_500_000_000))).toBe(2_500_000_000);
  });

  it('shortens counter placeholders in copy only', () => {
    expect(shortenCounterPlaceholder(1200, undefined, 'en', { interpolationkey: 'count' })).toBe('1.2K');
    expect(shortenCounterPlaceholder(1200, undefined, 'en', { interpolationkey: 'listens' })).toBe('1.2K');
    expect(shortenCounterPlaceholder(1200, undefined, 'en', { interpolationkey: 'amount' })).toBe(1200);
  });
});
