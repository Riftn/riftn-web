import type { QueryClient } from '@tanstack/react-query';
import { fetchBoostQueue } from '@/lib/api/dehub/superpowers';
import { getNFTInfo } from '@/lib/api/dehub';

/** Loads the boosted post beside the first feed page, so both are drawn together. */
export async function warmBoost(queryClient: QueryClient): Promise<void> {
  const boosts = await queryClient.fetchQuery({
    queryKey: ['superpowers', 'slots'], queryFn: () => fetchBoostQueue(), staleTime: 60_000, retry: false,
  });
  const top = boosts.find(boost => !(Date.parse(boost.endsAt) <= Date.now()));
  if (!top) return;
  const id = String(top.tokenId);
  await queryClient.prefetchQuery({ queryKey: ['pinned-post', id], queryFn: () => getNFTInfo(id), staleTime: 5 * 60_000 });
}
