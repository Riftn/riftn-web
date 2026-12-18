import { describe, expect, it } from 'vitest';
import { HIDDEN_CARDS_KEY, cardKey, readHiddenCards, withHiddenCards } from './hidden-cards';

describe('hidden cards', () => {
  it('round-trips through customs and keeps other settings', () => {
    const merged = withHiddenCards({ defaultLicense: 'cc0' }, new Set([cardKey({ chainId: 56, tokenId: '12' })]));
    expect(merged.defaultLicense).toBe('cc0');
    expect(readHiddenCards(merged).has('56:12')).toBe(true);
  });

  it('writes a placeholder, never an empty value, when nothing is hidden', () => {
    const merged = withHiddenCards({ [HIDDEN_CARDS_KEY]: '56:12' }, new Set());
    expect(merged[HIDDEN_CARDS_KEY]).toBe('-');
    expect(readHiddenCards(merged).size).toBe(0);
  });

  it('stays under the server value cap', () => {
    const many = new Set(Array.from({ length: 200 }, (_, i) => `56:${100000 + i}`));
    const value = String(withHiddenCards({}, many)[HIDDEN_CARDS_KEY]);
    expect(value.length).toBeLessThanOrEqual(480);
    expect(readHiddenCards({ [HIDDEN_CARDS_KEY]: value }).has('56:100199')).toBe(true);
  });
});
