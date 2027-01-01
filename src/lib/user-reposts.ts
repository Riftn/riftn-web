import { getNFTInfo, getUserProposalReposts, getUserReposts } from '@/lib/api/dehub';

/** What somebody reposted, each quote with the post it quotes. */
export function userRepostsQuery(address: string) {
  return {
    queryKey: ['user-reposts', address],
    queryFn: async () => {
      const result = [...((await getUserReposts(address, 1, 50)).result || [])];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const quotes = result.flatMap((item: any, index) => (item.isQuotePost && item.quotedTokenId && !item.quotedPost ? [{ item, index }] : []));
      // Five at a time: one request each.
      for (let from = 0; from < quotes.length; from += 5) {
        await Promise.allSettled(quotes.slice(from, from + 5).map(async ({ item, index }) => {
          const quotedPost = await getNFTInfo(String(item.quotedTokenId));
          if (quotedPost) result[index] = { ...item, quotedPost };
        }));
      }
      return result;
    },
    staleTime: 2 * 60 * 1000,
  };
}

/**
 * Governance proposals somebody reposted. They have no tokenId, so they come
 * from their own endpoint and merge into "All" as proposal cards.
 */
export function userProposalRepostsQuery(address: string) {
  return {
    queryKey: ['user-proposal-reposts', address.toLowerCase()],
    queryFn: () => getUserProposalReposts(address, 1, 50),
    staleTime: 2 * 60 * 1000,
    retry: false,
  };
}
