/**
 * Profile Avatar Cache Hook
 * ==========================
 * Provides live avatar URLs for creators using direct Riftn API calls.
 * No edge function needed — calls go straight to the public Riftn API
 * with TanStack Query caching to minimize network requests.
 * 
 * Uses stale-while-revalidate pattern for instant display with background refresh.
 * 
 * @module hooks/use-profile-avatar-cache
 */

import { useQuery } from '@tanstack/react-query';
import { getAccountInfo, type DeHubUser } from '@/lib/api/dehub';
import { buildAvatarUrl, extractAvatarPath } from '@/lib/media-url';

/** Cache time for avatar data - balanced for freshness vs API load */
const AVATAR_CACHE_STALE_MS = 5 * 60 * 1000; // 5 minutes
const AVATAR_CACHE_GC_MS = 30 * 60 * 1000; // 30 minutes

/** Query key prefix for avatar cache */
const AVATAR_QUERY_KEY = 'profile-avatar';

/**
 * Extract avatar URL from Riftn user response
 */
function extractUserAvatarUrl(user: DeHubUser): string | undefined {
  const rawPath = extractAvatarPath(user);
  const address = user.address || user.wallet_address || '';
  return buildAvatarUrl(address, rawPath);
}

/**
 * Fetch a single avatar directly from the Riftn API.
 * TanStack Query handles deduplication and caching.
 */
async function fetchAvatarDirect(address: string): Promise<string | null> {
  const user = await getAccountInfo(address);
  return extractUserAvatarUrl(user) ?? null;
}

/**
 * Hook to get a live avatar URL for a specific wallet address.
 * Uses direct Riftn API calls with TanStack Query caching.
 */
export function useProfileAvatar(
  walletAddress: string | undefined,
  fallbackUrl?: string
): string | undefined {
  const { data: avatarUrl } = useQuery({
    queryKey: [AVATAR_QUERY_KEY, walletAddress],
    queryFn: () => fetchAvatarDirect(walletAddress!),
    enabled: !!walletAddress,
    staleTime: AVATAR_CACHE_STALE_MS,
    gcTime: AVATAR_CACHE_GC_MS,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: true,
    retry: 1,
    placeholderData: fallbackUrl,
  });

  return avatarUrl ?? fallbackUrl;
}

