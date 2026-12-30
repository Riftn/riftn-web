/**
 * Is this whole post up for sale in the market? The feed's trolley asks.
 *
 * Only a few posts are listed at any time, so one read of the open Riftn post
 * listings answers for every card.
 */
import { useQuery } from '@tanstack/react-query';
import { fetchOrders, listingPostTokenId, type MarketOrder } from '@/lib/market/market-data';

/** The cheapest open listing per post that can be bought, somebody else's before your own. */
export function listedPosts(orders: readonly MarketOrder[], viewer?: string | null): Map<string, MarketOrder> {
  const me = viewer?.toLowerCase();
  const best = new Map<string, MarketOrder>();
  for (const order of orders) {
    const id = listingPostTokenId(order);
    if (!id || order.status !== 'active' || order.buyable === false) continue;
    const now = best.get(id);
    const mine = order.maker.toLowerCase() === me;
    const beats = !now
      || (now.maker.toLowerCase() === me ? !mine || cheaper(order, now) : !mine && cheaper(order, now));
    if (beats) best.set(id, order);
  }
  return best;
}

/** Prices in different coins can't be ranked here; the first one stays. */
const cheaper = (a: MarketOrder, b: MarketOrder) => a.currency === b.currency && a.chainId === b.chainId && BigInt(a.price) < BigInt(b.price);

export function usePostNftListing(tokenId: string | undefined, viewer?: string | null): MarketOrder | null {
  const { data } = useQuery({
    queryKey: ['nft-market', 'post-listings'],
    queryFn: async () => (await fetchOrders({ kind: 'listing', limit: 100 })).items,
    enabled: !!tokenId,
    staleTime: 60_000,
  });
  return tokenId && data?.length ? listedPosts(data, viewer).get(tokenId) ?? null : null;
}
