import { useMemo } from 'react';
import { getContacts } from '@/lib/api/dehub/dm';
import { getLikedPosts } from '@/lib/api/dehub/feed';
import { rankMutuals, recentScores } from '@/lib/rank-mutuals';
import { useQuery } from '@tanstack/react-query';
import { getFollowList, getMutualFollowers, type FollowListItem } from '@/lib/api/dehub';
import { useAuth } from '@/contexts/AuthContext';

interface UseMutualFollowersOptions {
  profileAddress: string | undefined;
  enabled?: boolean;
}

export function mutualFollowersQuery(walletAddress: string, profileAddress: string) {
  return {
    queryKey: ['mutual-followers-v3', walletAddress.toLowerCase(), profileAddress.toLowerCase()],
    queryFn: async (): Promise<{ items: FollowListItem[]; totalCount: number }> => {
      try {
        return await getMutualFollowers(profileAddress, 20);
      } catch {
        const [myFollowing, theirFollowers] = await Promise.all([
          getFollowList(walletAddress, 'following', { limit: 100 }),
          getFollowList(profileAddress, 'followers', { limit: 100 }),
        ]);
        const myFollowingSet = new Set(myFollowing.items.map((item) => item.address.toLowerCase()));
        const items = theirFollowers.items.filter((item) => myFollowingSet.has(item.address.toLowerCase()));
        return { items, totalCount: items.length };
      }
    },
    staleTime: 5 * 60 * 1000, // 5 min cache
    gcTime: 10 * 60 * 1000,
  };
}

/**
 * Mutual followers: people you follow who also follow the visited profile.
 * The server intersects the full lists; the old first-100-of-each check is
 * only a fallback while an older API is still live.
 */
export function useMutualFollowers({ profileAddress, enabled = true }: UseMutualFollowersOptions) {
  const { walletAddress, isAuthenticated } = useAuth();

  const isOwnProfile = !!(
    walletAddress &&
    profileAddress &&
    walletAddress.toLowerCase() === profileAddress.toLowerCase()
  );

  const shouldFetch = enabled && isAuthenticated && !!walletAddress && !!profileAddress && !isOwnProfile;

  const { data, isLoading } = useQuery({
    ...mutualFollowersQuery(walletAddress ?? '', profileAddress ?? ''),
    enabled: shouldFetch,
  });

  const { data: scores } = useQuery({
    queryKey: ['mutual-interactions', walletAddress?.toLowerCase()],
    enabled: shouldFetch && (data?.items.length ?? 0) > 1,
    staleTime: 300_000,
    gcTime: 300_000,
    queryFn: () => recentScores(walletAddress!,
      async () => (await getContacts(walletAddress!, 0, 50))
        .filter(c => !c.isGroup && !c.isBlocked && !c.isRequest && c.lastMessage)
        .map(c => c.otherUser?.address),
      async () => (await getLikedPosts(1, 50)).result.map(post => post.minter),
    ),
  });
  const mutuals = useMemo(() => rankMutuals(data?.items ?? [], item => item, scores ?? new Map()), [data, scores]);
  const totalCount = data?.totalCount ?? 0;
  return { mutuals, totalCount, isLoading: shouldFetch ? isLoading : false };
}
