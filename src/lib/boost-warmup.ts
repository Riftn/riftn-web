import type { QueryClient } from '@tanstack/react-query';
import type { BootBoost } from '@/boot/first-posts';
import { fetchBoostQueue, type QueuedBoost } from '@/lib/api/dehub/superpowers';
import { getNFTInfo, type DeHubNFT } from '@/lib/api/dehub';

/** What index.html already asked for with the first posts (src/boot/first-posts.ts). Used once. */
async function takeBootBoost(): Promise<BootBoost | null> {
  const w = window as unknown as { __DEHUB_BOOST__?: Promise<BootBoost | null> | null };
  const boot = w.__DEHUB_BOOST__;
  w.__DEHUB_BOOST__ = null;
  return boot ?? null;
}

/** Loads the boosted post beside the first feed page, so both are drawn together. */
export async function warmBoost(queryClient: QueryClient): Promise<void> {
  const boot = await takeBootBoost();
  const boosts = await queryClient.fetchQuery({
    queryKey: ['superpowers', 'slots'], queryFn: () => (boot ? boot.slots as QueuedBoost[] : fetchBoostQueue()), staleTime: 60_000, retry: false,
  });
  const top = boosts.find(boost => !(Date.parse(boost.endsAt) <= Date.now()));
  if (!top) return;
  const id = String(top.tokenId);
  const post = String(boot?.post?.tokenId) === id ? boot!.post as DeHubNFT : null;
  await queryClient.prefetchQuery({ queryKey: ['pinned-post', id], queryFn: () => post ?? getNFTInfo(id), staleTime: 5 * 60_000 });
}
