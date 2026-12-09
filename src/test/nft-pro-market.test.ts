import { describe, expect, it } from 'vitest';
import { changeText, depth, pickSweep, priceText, tapeKindOf, unitText, type Lot } from '@/lib/market/proMarket';

const lot = (key: string, price: number | null, over: Partial<Lot> = {}): Lot => ({
  key,
  name: key,
  image: null,
  contract: '0xc',
  tokenId: key,
  chainId: 1,
  price,
  unit: 'ETH',
  buy: price == null ? null : { kind: 'opensea', listing: {} as never },
  ...over,
});

describe('pro NFT market', () => {
  it('sweeps the cheapest buyable items first', () => {
    const lots = [lot('c', 3), lot('a', 1), lot('x', null), lot('b', 2)];
    expect(pickSweep(lots, 2).map((l) => l.key)).toEqual(['a', 'b']);
    expect(pickSweep(lots, 10).map((l) => l.key)).toEqual(['a', 'b', 'c']);
    expect(pickSweep(lots, 0)).toEqual([]);
  });

  it('keeps a sweep to one chain and one coin, and under the max price', () => {
    const lots = [lot('a', 1), lot('b', 1.5, { chainId: 8453 }), lot('c', 2, { unit: 'WETH' }), lot('d', 4)];
    expect(pickSweep(lots, 10).map((l) => l.key)).toEqual(['a', 'd']);
    expect(pickSweep(lots, 10, 3).map((l) => l.key)).toEqual(['a']);
  });

  it('counts listings per price band from the floor up', () => {
    const lots = [1, 1, 1.1, 2, 3, 10].map((p, i) => lot(String(i), p));
    const bands = depth(lots, 4);
    expect(bands[0].from).toBe(1);
    expect(bands.reduce((s, b) => s + b.count, 0)).toBe(6);
    expect(bands[0].count).toBe(5);
    expect(depth([lot('x', null)])).toEqual([]);
  });

  it('reads prices, coins and change the trader way', () => {
    expect(priceText(0.07481)).toBe('0.0748');
    expect(priceText(null)).toBe('—');
    expect(unitText('DHB')).toBe('Tokens');
    expect(changeText(12.345)).toBe('+12.3%');
    expect(changeText(-4)).toBe('-4.0%');
    expect(tapeKindOf('bought')).toBe('sale');
    expect(tapeKindOf('tipped')).toBeNull();
  });
});
