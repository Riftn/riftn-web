/**
 * Riftn Search Hook
 * ==================
 * Provides search functionality using the Riftn /api/search endpoint.
 * Includes debouncing, pagination, and content type filtering.
 * 
 * @module hooks/use-dehub-search
 */

import { useInfiniteQuery, useMutation, keepPreviousData } from '@tanstack/react-query';
import {
  universalSearch,
  logSearchAnalytics,
  type DeHubNFT,
  type SearchAccount,
  type SearchLivestream,
  type UniversalSearchResponse,
  type SearchSuggestion,
  type SearchLogParams,
} from '@/lib/api/dehub';
import { buildAvatarUrl, extractAvatarPath } from '@/lib/media-url';
import { translateCopy as _translateCopy } from '@/i18n/copy';
import { personHandle } from '@/lib/person-name';

export interface SearchCreator {
  id: string;
  name: string;
  handle: string;
  /**
   * Staked DHB and the tier the holder has grandfathered — the badge beside
   * the name. A result row is an account row like any other, so it wears the
   * same badge the leaderboard next to it draws.
   */
  badgeBalance?: number;
  badgeLock?: { tier: string; requirement: number } | null;
  /** Canonical handle for the badge override table. */
  badgeUsername?: string;
  avatar?: string;
  verified: boolean;
  bio?: string;
  followerCount?: number;
  isFollowing?: boolean;
  followsYou?: boolean;
  /** Raw avatar path from the API, for cards that size their own avatar. */
  avatarPath?: string;
  /** Profile banner path, for the profile-card people results. */
  coverImageUrl?: string | null;
}

export interface UseDeHubSearchOptions {
  /** Search query text */
  query: string;
  /** Search type filter: "accounts" | "videos" | "livestreams" | undefined for all */
  type?: 'accounts' | 'videos' | 'livestreams';
  /** Post type filter for videos: "video" | "feed-images" | "feed-simple" | "feed-all" */
  postType?: string;
  /** Whether the search is enabled */
  enabled?: boolean;
  /** User wallet address for like/dislike state */
  address?: string;
  /** Items per page */
  limit?: number;
  /** Reads page `n` (from 1) in another size than `limit`, for a list that asks for more at a time further down. */
  pageOf?: (n: number) => { page: number; limit: number };
  /** Category filter (for legacy compatibility) */
  category?: string;
  /** Sort mode (for legacy compatibility) */
  sortMode?: 'new' | 'popular' | 'trending';
  /** Minimum query length required (default: 3) */
  minQueryLength?: number;
}

export interface SearchPageResult {
  accounts: SearchAccount[];
  videos: DeHubNFT[];
  livestreams: SearchLivestream[];
  page: number;
  hasMore: boolean;
  total?: number;
}

/**
 * Map tab name to API type parameter
 */
export function getTypeForTab(tab: string): 'accounts' | 'videos' | 'livestreams' | undefined {
  switch (tab) {
    case 'people':
      return 'accounts';
    case 'videos':
    case 'images':
    case 'music':
      return 'videos';
    case 'live':
      return 'livestreams';
    default:
      return undefined; // search all
  }
}

/**
 * Map tab name to API postType parameter (for video type searches)
 */
export function getPostTypeForTab(tab: string): string | undefined {
  switch (tab) {
    case 'images':
      return 'feed-images';
    case 'videos':
      return 'video';
    case 'music':
      return 'audio';
    default:
      return undefined;
  }
}

/**
 * Convert SearchAccount to SearchCreator format
 */
export function mapAccountToCreator(account: SearchAccount): SearchCreator {
  // Use centralized utility - handles all avatar field variations
  const rawAvatarPath = extractAvatarPath(account);
  
  return {
    id: account.address || account.id,
    name: account.displayName || account.username || _translateCopy("copy.b512d97e7cbf", { defaultValue: "User" }),
    handle: personHandle(account),
    avatar: rawAvatarPath 
      ? buildAvatarUrl(account.address, rawAvatarPath) 
      : undefined,
    badgeBalance: account.hideBadgeAndBalance ? 0 : account.badgeBalance,
    badgeLock: account.hideBadgeAndBalance ? null : account.badgeLock,
    badgeUsername: account.username,
    verified: account.verified || false,
    bio: account.bio ?? account.aboutMe ?? undefined,
    followerCount: account.followerCount ?? account.followers,
    isFollowing: account.isFollowing,
    followsYou: account.followsYou,
    avatarPath: rawAvatarPath || undefined,
    coverImageUrl: account.coverImageUrl ?? null,
  };
}

/**
 * Extract unique creators from NFT results (for backwards compatibility)
 */
export function extractUniqueCreators(nfts: DeHubNFT[]): SearchCreator[] {
  const creatorMap = new Map<string, SearchCreator>();

  if (!Array.isArray(nfts)) return [];

  nfts.forEach((nft) => {
    // Skip if no nft or minter info available
    if (!nft || !nft.minter) return;
    
    const minterId = nft.minter;
    if (creatorMap.has(minterId)) return;
    
    // API uses minterUsername (preferred) or mintername as fallback
    const username = nft.minterUsername || nft.mintername;

    creatorMap.set(minterId, {
      id: minterId,
      name: nft.minterDisplayName || username || _translateCopy("copy.b512d97e7cbf", { defaultValue: "User" }),
      handle: `@${username || minterId.slice(0, 8)}`,
      avatar: buildAvatarUrl(minterId, extractAvatarPath(nft)),
      badgeBalance: nft.minterUser?.hideBadgeAndBalance ? 0 : nft.minterUser?.badgeBalance,
      badgeLock: nft.minterUser?.hideBadgeAndBalance ? null : nft.minterUser?.badgeLock,
      badgeUsername: username,
      verified: false, // API doesn't return verification on NFT objects
      bio: undefined,
    });
  });

  return Array.from(creatorMap.values()).filter(creator => creator.id);
}

/**
 * Hook to search Riftn content with debouncing and pagination
 */
export function useDeHubSearch({
  query,
  type,
  postType,
  enabled = true,
  address,
  limit = 15,
  pageOf,
  minQueryLength = 3,
}: UseDeHubSearchOptions) {
  // Use the query directly — callers are responsible for debouncing
  // (Previously debounced internally, but this caused race conditions when
  // other hooks received the raw query at different timing)
  const trimmedQuery = query.trim();

  // Only enable if query meets minimum length requirement
  const shouldFetch = enabled && trimmedQuery.length >= minQueryLength;

  return useInfiniteQuery({
    // The sizes are part of the key: a list that goes on from another list's
    // smaller first page would skip the rows in between.
    queryKey: ['dehub-search', trimmedQuery, type, postType, address?.toLowerCase(), limit, pageOf?.(4).limit],
    queryFn: async ({ pageParam = 0 }): Promise<SearchPageResult> => {
      const asked = pageOf?.(pageParam + 1) ?? { page: pageParam + 1, limit };
      const result = await universalSearch({
        q: trimmedQuery,
        type,
        postType,
        page: asked.page - 1,
        unit: asked.limit,
        address,
      });

      return {
        accounts: result.accounts || [],
        videos: result.videos || [],
        livestreams: result.livestreams || [],
        page: pageParam,
        hasMore: result.has_more || false,
        total: result.total,
      };
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.hasMore) {
        return lastPage.page + 1;
      }
      return undefined;
    },
    initialPageParam: 0,
    enabled: shouldFetch,
    staleTime: 1000 * 60 * 2, // 2 minutes
    retry: 2,
    // Keep the previous results on screen while the next query/tab loads —
    // typing or switching result tabs used to wipe the list to a spinner.
    placeholderData: keepPreviousData,
  });
}

/**
 * Utility to get all accounts from paginated search results
 */
export function flattenSearchAccounts(data: { pages: Array<SearchPageResult> } | undefined): SearchAccount[] {
  if (!data?.pages) return [];
  return data.pages.flatMap((page) => page.accounts || []).filter(Boolean);
}

// Re-export types for convenience
export type { SearchSuggestion, SearchLogParams };

/**
 * Hook for logging search analytics
 */
export function useSearchAnalytics() {
  return useMutation({
    mutationFn: logSearchAnalytics,
    // Fire and forget - no need to handle errors for analytics
    onError: (error) => {
      console.debug('Search analytics log failed:', error);
    },
  });
}
