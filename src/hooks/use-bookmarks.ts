import { useTranslation as _useCopy } from 'react-i18next';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSavedPosts, getLikedPosts, getWatchHistory, clearWatchHistory, toggleSavePost, DeHubNFT, getNFTInfo } from '@/lib/api/dehub';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { mapToImagePost, mapToTextPost, mapToVideoItem, type UnifiedFeedItem } from '@/hooks/use-unified-feed';
import { isReelVideo } from '@/lib/profile-reel';
import type { FeedItem } from '@/types/feed.types';
import { bumpSaveCount, saveCountKey } from '@/hooks/use-post-save-count';

export type BookmarkType = 'all' | 'liked' | 'history' | 'folders' | 'ppv' | 'images' | 'videos' | 'music' | 'text';

// Songs and other audio posts map to video cards, so they need their own check
// to get a Music filter instead of sitting under Videos (Requests 12b1c9e0).
function isMusicNFT(nft: DeHubNFT): boolean {
  return /audio/.test(String(nft.postType || nft.media_type || ''));
}

const PAGE_SIZE = 20;

const savedPostsKey = (wallet: string | null, sort = 'all') =>
  ['bookmarks', 'saved', wallet, sort] as const;

/**
 * A saved post is drawn from the same mappers as Home, so it looks the way it
 * did where it was saved: songs keep their player, articles their cover and
 * title, quotes the quoted post, and people their names.
 */
export function bookmarkFeedItem(nft: DeHubNFT, index = 0): FeedItem {
  const row = nft as unknown as UnifiedFeedItem;
  const postType = (nft.postType || nft.media_type) as string | undefined;
  switch (postType) {
    case 'feed-images':
    case 'image':
      return mapToImagePost(row, index);
    case 'feed-simple':
    case 'feed-all':
    case 'text':
    case 'article':
      return mapToTextPost(row, index);
    case undefined:
    case '':
      if (nft.videoUrl || isReelVideo(nft)) return mapToVideoItem(row, index);
      return nft.imageUrls?.length || nft.imageUrl ? mapToImagePost(row, index) : mapToTextPost(row, index);
    default:
      return mapToVideoItem(row, index);
  }
}

// ============================================================================
// MAIN HOOK
// ============================================================================

export function useBookmarks(type: BookmarkType = 'all', searchQuery: string = '', sort?: 'oldest' | 'newest') {
  const { isAuthenticated, walletAddress: address } = useAuth();
  const walletAddress = isAuthenticated ? address : null;
  const wallet = walletAddress?.toLowerCase() ?? null;
  const queryClient = useQueryClient();

  // Saved posts query with infinite scroll
  const savedQuery = useInfiniteQuery({
    queryKey: savedPostsKey(wallet, sort),
    queryFn: async ({ pageParam = 1 }) => {
      const response = await getSavedPosts(pageParam, PAGE_SIZE, sort);
      const data = response.result || [];
      const hasMore = response.pagination?.hasMore ?? data.length >= PAGE_SIZE;
      return {
        items: data,
        nextPage: hasMore ? pageParam + 1 : undefined,
        totalCount: response.pagination?.totalCount,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    initialPageParam: 1,
    // 'folders' is served by BookmarkFoldersPanel off its own endpoint — this
    // query would otherwise fetch the whole saved list behind an unused tab.
    enabled: !!walletAddress && type !== 'liked' && type !== 'history' && type !== 'ppv' && type !== 'folders',
    staleTime: 2 * 60 * 1000,
  });

  // Watch history query with infinite scroll
  const historyQuery = useInfiniteQuery({
    queryKey: ['bookmarks', 'history', wallet],
    queryFn: async ({ pageParam = 0 }) => {
      const response = await getWatchHistory(pageParam, PAGE_SIZE, walletAddress || undefined);
      const data = response.result || [];
      return {
        items: data,
        nextPage: data.length >= PAGE_SIZE ? pageParam + 1 : undefined,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    initialPageParam: 0,
    enabled: !!walletAddress && type === 'history',
    staleTime: 2 * 60 * 1000,
  });

  // Liked posts query with infinite scroll
  const likedQuery = useInfiniteQuery({
    queryKey: ['bookmarks', 'liked', wallet],
    queryFn: async ({ pageParam = 1 }) => {
      const response = await getLikedPosts(pageParam, PAGE_SIZE);
      const items = response.result || [];
      const hasMore = response.pagination?.hasMore ?? items.length >= PAGE_SIZE;
      const totalCount = response.pagination?.totalCount ?? items.length;
      return {
        items,
        nextPage: hasMore ? pageParam + 1 : undefined,
        totalCount,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    initialPageParam: 1,
    enabled: !!walletAddress && type === 'liked',
    staleTime: 2 * 60 * 1000,
  });

  // Share purchase IDs with unlock checks; only hydrate one visible page.
  const purchaseOptions = {
    queryKey: ['ppv-purchases-lookup', walletAddress],
    queryFn: async () => {
      if (!walletAddress) return new Set<string>();
      const { data, error } = await supabase.from('ppv_purchases')
        .select('token_id').eq('buyer_address', walletAddress.toLowerCase())
        .order('created_at', { ascending: false }).order('token_id', { ascending: true });
      if (error) throw error;
      return new Set((data || []).map(p => String(p.token_id)));
    },
    staleTime: 2 * 60 * 1000,
  };
  const ppvPurchasesQuery = useQuery({ ...purchaseOptions, enabled: !!walletAddress && isAuthenticated });
  const purchasedTokenIds = ppvPurchasesQuery.data || new Set<string>();
  const ppvQuery = useInfiniteQuery({
    queryKey: ['bookmarks', 'ppv', 'paged', walletAddress],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const ids = [...await queryClient.ensureQueryData(purchaseOptions)];
      const page = ids.slice(pageParam, pageParam + PAGE_SIZE);
      const nfts: Array<DeHubNFT | null> = new Array(page.length);
      let cursor = 0;
      await Promise.all(Array.from({ length: Math.min(4, page.length) }, async () => {
        while (cursor < page.length) {
          const index = cursor++;
          nfts[index] = await getNFTInfo(page[index]).catch(() => null);
        }
      }));
      return { items: nfts.filter(Boolean) as DeHubNFT[], nextPage: pageParam + PAGE_SIZE < ids.length ? pageParam + PAGE_SIZE : undefined };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    enabled: isAuthenticated && (type === 'ppv' || type === 'all') && !!walletAddress,
    staleTime: 2 * 60 * 1000,
  });

  // Use the appropriate query based on type
  const isPPVTab = type === 'ppv';
  const activeQuery = type === 'liked' ? likedQuery : type === 'history' ? historyQuery : savedQuery;
  
  // Flatten all pages into a single array
  const savedNFTs = activeQuery.data?.pages.flatMap(page => page.items) || [];
  const ppvNFTs = ppvQuery.data?.pages.flatMap(page => page.items) || [];
  
  let allNFTs: DeHubNFT[];
  if (isPPVTab) {
    allNFTs = ppvNFTs;
  } else if (type === 'all') {
    // Merge saved posts + PPV purchases, deduplicating by tokenId
    const seenIds = new Set(savedNFTs.map(n => String(n.tokenId)));
    const uniquePPV = ppvNFTs.filter(n => !seenIds.has(String(n.tokenId)));
    allNFTs = [...savedNFTs, ...uniquePPV];
  } else {
    allNFTs = savedNFTs;
  }
  
  const musicIds = new Set(allNFTs.filter(isMusicNFT).map(n => String(n.tokenId)));

  // Map to feed items
  let feedItems = allNFTs.map(bookmarkFeedItem);
  
  // For PPV tab, mark all as unlocked (they're all purchased).
  // For other tabs, only unlock PPV items the user has actually purchased.
  feedItems = feedItems.map(item => {
    if (item.type === 'post') return item;
    const isPPVItem = ('isPPV' in item && item.isPPV);
    if (!isPPVItem) return item;
    
    if (isPPVTab) {
      return { ...item, isUnlocked: true };
    }
    // For non-PPV tabs: only unlock if user purchased this token
    const hasPurchased = purchasedTokenIds.has(String(item.id));
    if (hasPurchased) {
      return { ...item, isUnlocked: true };
    }
    // Ensure PPV stays locked - don't let missing API flags bypass gating
    return item;
  });
  
  // Apply type filtering
  if (type === 'images') {
    feedItems = feedItems.filter(item => item.type === 'image');
  } else if (type === 'videos') {
    feedItems = feedItems.filter(item => item.type === 'video' && !musicIds.has(String(item.id)));
  } else if (type === 'music') {
    feedItems = feedItems.filter(item => musicIds.has(String(item.id)));
  } else if (type === 'text') {
    feedItems = feedItems.filter(item => item.type === 'post');
  }
  
  // Apply search filter
  if (searchQuery.trim()) {
    const lowerQuery = searchQuery.toLowerCase();
    feedItems = feedItems.filter(item => {
      if (item.type === 'video') {
        return item.title.toLowerCase().includes(lowerQuery) ||
               item.channel.toLowerCase().includes(lowerQuery);
      }
      if (item.type === 'image') {
        return item.title?.toLowerCase().includes(lowerQuery) ||
               item.description?.toLowerCase().includes(lowerQuery) ||
               item.username.toLowerCase().includes(lowerQuery);
      }
      if (item.type === 'post') {
        return item.content.toLowerCase().includes(lowerQuery) ||
               item.author.name.toLowerCase().includes(lowerQuery);
      }
      return false;
    });
  }

  const queryState = isPPVTab
    ? { isLoading: ppvQuery.isLoading, isError: ppvQuery.isError, isLoadingError: ppvQuery.isLoadingError, error: ppvQuery.error, refetch: ppvQuery.refetch, fetchNextPage: ppvQuery.fetchNextPage, hasNextPage: ppvQuery.hasNextPage, isFetchingNextPage: ppvQuery.isFetchingNextPage }
    : { isLoading: activeQuery.isLoading, isError: activeQuery.isError, isLoadingError: activeQuery.isLoadingError, error: activeQuery.error, refetch: activeQuery.refetch, fetchNextPage: activeQuery.fetchNextPage, hasNextPage: activeQuery.hasNextPage, isFetchingNextPage: activeQuery.isFetchingNextPage };
  if (type === 'all') {
    queryState.hasNextPage = !!activeQuery.hasNextPage || !!ppvQuery.hasNextPage;
    queryState.isFetchingNextPage = activeQuery.isFetchingNextPage || ppvQuery.isFetchingNextPage;
    queryState.fetchNextPage = (async () => {
      const results = await Promise.all([
        activeQuery.hasNextPage ? activeQuery.fetchNextPage() : Promise.resolve(undefined),
        ppvQuery.hasNextPage ? ppvQuery.fetchNextPage() : Promise.resolve(undefined),
      ]);
      return results[0] ?? results[1];
    }) as typeof queryState.fetchNextPage;
  }

  return {
    bookmarks: feedItems,
    // Every saved post, not only the pages loaded so far.
    totalCount: Math.max(allNFTs.length, (type === 'all' && savedQuery.data?.pages[0]?.totalCount) || 0),
    ...queryState,
  };
}

export function useClearWatchHistory() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: clearWatchHistory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookmarks', 'history'] });
      toast.success(_copy("copy.4c295ff782b6", { defaultValue: "Watch history cleared" }));
    },
    onError: () => {
      toast.error(_copy("copy.00a9c07f6bd4", { defaultValue: "Couldn't clear history" }));
    },
  });
}

/**
 * Hook to manage bookmark state for a single post
 */
export function useBookmarkPost(tokenId: string | number) {
  const { t: _copy } = _useCopy();
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const wallet = isAuthenticated ? walletAddress?.toLowerCase() ?? null : null;
  const queryClient = useQueryClient();
  
  // Check if this post is in the bookmarks. Every card in every mounted feed
  // shares this one query — `select` collapses it to a boolean per card, so a
  // bookmark toggle only re-renders the cards whose boolean actually flipped
  // instead of every card in the app.
  const { data: derivedBookmarked = false } = useInfiniteQuery({
    queryKey: savedPostsKey(wallet),
    queryFn: async ({ pageParam = 1 }) => {
      const response = await getSavedPosts(pageParam, PAGE_SIZE);
      return {
        items: response.result || [],
        nextPage: (response.pagination?.hasMore ?? (response.result?.length || 0) >= PAGE_SIZE) ? pageParam + 1 : undefined,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    initialPageParam: 1,
    enabled: !!wallet,
    staleTime: 2 * 60 * 1000,
    select: (data) =>
      data.pages.some(page =>
        page.items.some((nft: { tokenId: string | number }) => String(nft.tokenId) === String(tokenId))
      ),
  });

  // Optimistic override: the icon flips the instant the user taps, while the
  // server call + background list refresh happen behind it. Cleared once the
  // refetched list agrees with the override.
  const target = useMemo(() => ({ wallet, tokenId }), [wallet, tokenId]);
  const active = useRef<typeof target | null>(target);
  const pending = useRef(new Set<typeof target>());
  useLayoutEffect(() => {
    active.current = target;
    return () => { active.current = null; };
  }, [target]);
  const [choice, setChoice] = useState<{ target: typeof target; saved: boolean } | null>(null);
  const override = choice?.target === target ? choice.saved : null;
  useEffect(() => {
    if (choice && (choice.target !== target || derivedBookmarked === choice.saved)) setChoice(null);
  }, [choice, derivedBookmarked, target]);
  const isBookmarked = override ?? derivedBookmarked;

  const toggleMutation = useMutation({
    scope: { id: 'bookmark:' + wallet + ':' + tokenId },
    mutationFn: (vars: { target: typeof target; next: boolean; onSaved?: () => void }) => {
      if (vars.target !== active.current) throw new Error('Bookmark target changed');
      return toggleSavePost(vars.target.tokenId, vars.next);
    },
    onSettled: (_data, _error, vars) => { pending.current.delete(vars.target); },
    onSuccess: (_data, { target: submitted, next, onSaved }) => {
      // Background refresh of the saved lists only — liked/history/ppv are
      // untouched by a save toggle, so don't tear those down.
      queryClient.invalidateQueries({ queryKey: ['bookmarks', 'saved', submitted.wallet] });
      if (submitted !== active.current) return;
      toast.success(next ? _copy("copy.037df3bbbaee", { defaultValue: "Saved to bookmarks" }) : _copy("copy.e4d2fa5b248e", { defaultValue: "Removed from bookmarks" }));
      // Only on the save half of the toggle — un-bookmarking shouldn't offer to
      // file the post anywhere.
      if (next) onSaved?.();
    },
    onError: (_err, { target: submitted, next }) => {
      if (submitted !== active.current) {
        queryClient.invalidateQueries({ queryKey: saveCountKey(submitted.tokenId) });
        return;
      }
      setChoice({ target: submitted, saved: !next });
      bumpSaveCount(queryClient, submitted.tokenId, next ? -1 : 1);
      toast.error(_copy("copy.eb59ee20e10b", { defaultValue: "Couldn't update bookmark" }));
    },
  });

  /**
   * @param onSaved Fired once the server confirms a *save* (never an un-save) —
   *   used to offer folder selection after saving.
   */
  const toggleBookmark = (onSaved?: () => void) => {
    if (!wallet) {
      openLoginModal();
      return;
    }

    if (pending.current.has(target)) return;
    pending.current.add(target);
    const next = !isBookmarked;
    setChoice({ target, saved: next });
    bumpSaveCount(queryClient, tokenId, next ? 1 : -1);
    toggleMutation.mutate({ target, next, onSaved });
  };

  return {
    isBookmarked,
    // Always false: the toggle is optimistic, so buttons should never dim or
    // disable while the round-trip completes.
    isLoading: false,
    toggleBookmark,
  };
}
