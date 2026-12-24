/**
 * Market activity: everything happening on the NFT and Fractions market,
 * optionally including every payment (tips, sends, unlocks, staking...), newest first, with
 * who did it. One server list (api /market/activity) so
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
  | 'minted'
  | 'tipped'
  | 'sentTokens'
  | 'unlocked'
  | 'staked'
  | 'unstaked'
  | 'earnedBounty'
  | 'boughtUsername'
  | 'boughtAccount';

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
  /** wallet = tips, sends, unlocks, staking, bounties and name/account sales. */
  market: 'fractions' | 'nft' | 'wallet';
  at: string;
  actor: MarketActivityPerson;
  other: MarketActivityPerson | null;
  item: MarketActivityItem;
  item2: MarketActivityItem | null;
  quantity: number | null;
  amount: number | null;
  symbol: string | null;
  dropNumber: number | null;
  /** Set when a tip went to a comment on the post, not the post itself. */
  commentId?: string | null;
}

interface Page {
  items: MarketActivityEvent[];
  nextBefore: string | null;
}

export const MARKET_ACTIVITY_PAGE = 20;

export function useMarketActivity(pageSize = MARKET_ACTIVITY_PAGE, includePayments = false) {
  return useInfiniteQuery({
    queryKey: ['market-activity', includePayments ? 'all' : 'market', pageSize],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      apiCall<Page>('/api/market/activity', {
        params: { all: includePayments ? 1 : undefined, limit: pageSize, before: pageParam ?? undefined },
      }),
    getNextPageParam: (last) => last.nextBefore ?? undefined,
    staleTime: 20_000,
  });
}
