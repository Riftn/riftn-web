import { describe, expect, it } from 'vitest';
import type { MarketOrder } from '@/lib/market/market-data';
import { listedPosts } from './use-post-nft-listing';

const order = (over: Partial<MarketOrder>) => ({ kind: 'listing', isDehub: true, status: 'active', chainId: 56, currency: '0x0', price: '5', maker: '0xa', tokenId: '1', ...over }) as MarketOrder;

describe('whole posts for sale', () => {
  it('keeps the cheapest open listing of a post, and other people before you', () => {
    const map = listedPosts([order({ maker: '0xME', price: '1' }), order({ price: '9' }), order({ price: '4', maker: '0xb' })], '0xme');
    expect(map.get('1')?.maker).toBe('0xb');
  });

  it('leaves out other collections, bundles, and orders nobody can fill', () => {
    const item = { contract: '0xc', tokenId: '1', amount: '1', standard: 'erc1155' as const };
    expect(listedPosts([order({ isDehub: false }), order({ items: [item, item] }), order({ buyable: false }), order({ status: 'unfillable' })]).size).toBe(0);
  });

  it('shows your own when it is the only one', () => {
    expect(listedPosts([order({ maker: '0xME' })], '0xme').has('1')).toBe(true);
  });
});
