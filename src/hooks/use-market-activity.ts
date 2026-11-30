/**
 * Market activity: everything happening on the NFT and Fractions market,
 * newest first, with who did it. One server list (api /market/activity) so
 * every kind of event reads the same way on web and app.
 */
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiCall } from '@/lib/api/dehub/core';
import type { BadgeLock } from '@/lib/staking-badges';

export type MarketActivityVerb =
  | 'bought'
  | 'claimed'
  | 'listed'
  | 'fractioned'
  | 'offered'
  | 'sent'
  | 'swapped'
  | 'auctioned'
  | 'won'
  | 'dropped'
  | 'minted';

export interface MarketActivityPerson {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
  badgeBalance: number | null;
  badgeLock: BadgeLock | null;
}

export interface MarketActivityItem {
  postId: string | null;
  chainId: number | null;
  contract: string | null;
  tokenId: string | null;
  name: string | null;
  image: string | null;
}

export interface MarketActivityEvent {
  id: string;
  verb: MarketActivityVerb;
  market: 'fractions' | 'nft';
  at: string;
  actor: MarketActivityPerson;
  other: MarketActivityPerson | null;
  item: MarketActivityItem;
  item2: MarketActivityItem | null;
  quantity: number | null;
  amount: number | null;
  symbol: string | null;
  dropNumber: number | null;
}

interface Page {
  items: MarketActivityEvent[];
  nextBefore: string | null;
}

export const MARKET_ACTIVITY_PAGE = 20;

export function useMarketActivity(pageSize = MARKET_ACTIVITY_PAGE) {
  return useInfiniteQuery({
    queryKey: ['market-activity', pageSize],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      apiCall<Page>('/api/market/activity', { params: { limit: pageSize, before: pageParam ?? undefined } }),
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    staleTime: 20_000,
  });
}
