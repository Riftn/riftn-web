import { describe, expect, it, vi } from 'vitest';
import type { MarketOrder } from '@/lib/market/market';
import { marketStats, orderByPrice } from '@/lib/market/useMarketBook';

vi.mock('@/lib/market/market', () => ({ fetchOrders: vi.fn() }));

function order(changes: Partial<MarketOrder> = {}) {
  return { chainId: 8453, contract: 'art', tokenId: '42', standard: 'erc721', currency: 'eth',
    currencyDecimals: 18, price: '100', amount: '1', ...changes } as MarketOrder;
}

describe('Collect and Pro quotes', () => {
  it('orders base units without rounding and keeps payment assets together', () => {
    const a = order({ price: '9007199254740993' });
    const b = order({ price: '9007199254740992' });
    const token = order({ currency: 'rift', price: '1' });
    expect(orderByPrice([a, token, b])).toEqual([b, a, token]);
  });

  it('prevents a bundle, multi-copy lot or another currency setting a lower unit price', () => {
    const item = order();
    const lot = order({ amount: '3', price: '2' });
    const other = order({ price: '1', currency: 'rift' });
    const bundle = order({ price: '5', items: [item, other] });
    expect(marketStats([item, lot, bundle, other], [], [], 7).floor).toBe(item);
  });

  it('matches an offer only to the correct chain, contract and token scope', () => {
    const item = order();
    const any = order({ kind: 'offer', isCollection: true, tokenId: '*', price: '8' });
    const bids = [any, order({ chainId: 1 }), order({ contract: 'copy' }), order({ tokenId: '23' })];
    const stats = marketStats([item], bids, [], 7);
    expect(stats.best(item)).toBe(any);
    expect(stats.best(order({ amount: '4' }))).toBeUndefined();
  });

  it('leaves declining-price fills out of historical prices', () => {
    const sale = order({ status: 'filled', filledAt: new Date().toISOString() });
    const stats = marketStats([sale], [], [{ ...sale, endPrice: '20' }, sale], 1);
    expect(stats.history).toEqual([sale]);
    expect(stats.points).not.toContain('NaN');
  });
});
