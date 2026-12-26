import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchCollected, type CollectedPage } from '@/lib/market/collected';

const MISS: CollectedPage = { hidden: false, items: [], more: {}, failed: [] };

/** A wallet's NFTs on every chain; each next page reads only the chains that have more. */
export function useCollectedNfts(address: string | null | undefined, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: ['collected-nfts', address?.toLowerCase()],
    enabled: !!address && enabled,
    staleTime: 5 * 60_000,
    initialPageParam: null as Record<string, string> | null,
    queryFn: async ({ pageParam }): Promise<CollectedPage> => {
      if (!pageParam) return fetchCollected(address!);
      const pages = await Promise.all(
        Object.entries(pageParam).map(([chain, key]) =>
          fetchCollected(address!, Number(chain), key).catch(() => ({ ...MISS, failed: [Number(chain)] }))),
      );
      return pages.reduce<CollectedPage>((acc, p) => ({
        hidden: acc.hidden || p.hidden,
        items: [...acc.items, ...p.items],
        more: { ...acc.more, ...p.more },
        failed: [...acc.failed, ...p.failed],
      }), MISS);
    },
    getNextPageParam: (last) => (Object.keys(last.more).length ? last.more : undefined),
  });
  const pages = query.data?.pages ?? [];
  const seen = new Set<string>();
  const items = pages.flatMap((p) => p.items).filter((n) => {
    const key = `${n.chainId}:${n.contract}:${n.tokenId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    ...query,
    items,
    hidden: pages[0]?.hidden ?? false,
    failed: pages[pages.length - 1]?.failed ?? [],
  };
}
