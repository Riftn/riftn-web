/**
 * Related Posts Feed Component
 * ============================
 * Displays an infinite scroll feed of recent text posts below the main post.
 * Latest text posts with pagination (no ad slot on post pages).
 */

import { CardFrost } from '@/components/app/feeds/CardFrost';
import { useRef, useEffect, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { searchNFTs } from '@/lib/api/dehub';
import { mapToTextPost, type UnifiedFeedItem } from '@/hooks/use-unified-feed';
import { PostCard } from '@/components/app/cards/PostCard';
import { ProfileFormatFeed } from './ProfileFormatFeed';
import { usePostProfileFeedOrigin } from '@/lib/profile-feed-origin';

const AD_POST_ID = '2008';
const ITEMS_PER_PAGE = 10;

interface RelatedPostsFeedProps {
  currentPostId: string;
}

/** Opened from a profile tab: that creator's next posts instead. */
export function RelatedPostsFeed(props: RelatedPostsFeedProps) {
  const origin = usePostProfileFeedOrigin(props.currentPostId);
  const related = <LatestPostsFeed {...props} />;
  return origin ? <ProfileFormatFeed origin={origin} currentPostId={props.currentPostId} fallback={related} /> : related;
}

function LatestPostsFeed({ currentPostId }: RelatedPostsFeedProps) {
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);


  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: postsLoading,
  } = useInfiniteQuery({
    queryKey: ['related-posts-feed', currentPostId],
    queryFn: async ({ pageParam = 0 }) => {
      const response = await searchNFTs({
        sortMode: 'new',
        status: 'all',
        postType: 'feed-simple',
        page: pageParam,
        unit: ITEMS_PER_PAGE,
      });

      const rawData = (response as any).result || response.data || [];

      const filtered = rawData.filter((nft: any) => {
        const id = String(nft.tokenId || nft.id);
        return id !== currentPostId && id !== AD_POST_ID;
      });

      return {
        data: filtered,
        page: pageParam,
        hasMore: rawData.length >= ITEMS_PER_PAGE,
      };
    },
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.page + 1 : undefined,
    initialPageParam: 0,
    staleTime: 1000 * 60 * 5,
  });

  const posts = data?.pages.flatMap((page, pageIndex) =>
    page.data.map((nft: any, index: number) => mapToTextPost(nft as UnifiedFeedItem, pageIndex * ITEMS_PER_PAGE + index))
  ) || [];

  const handleLoadMore = useCallback(() => {
    if (isFetchingRef.current || !hasNextPage || isFetchingNextPage || postsLoading) return;
    isFetchingRef.current = true;
    fetchNextPage().finally(() => {
      isFetchingRef.current = false;
    });
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, postsLoading]);

  useEffect(() => {
    if (postsLoading || posts.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '200px', threshold: 0.01 }
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [handleLoadMore, postsLoading, posts.length]);

  const isLoading = postsLoading;

  if (isLoading && posts.length === 0) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 text-zinc-400 animate-spin" />
      </div>
    );
  }

  return (
    <div data-feed-root className="flex flex-col gap-4 pt-[30px]">
      {/* Latest Text Posts */}
      {posts.map((post) => (
        <div key={post.id} data-feed-item className="rounded-xl bg-white/[0.03] p-3">
          <CardFrost flush />
          <PostCard post={post} />
        </div>
      ))}

      {/* Load More Trigger */}
      <div ref={loadMoreRef} className="h-20 flex items-center justify-center">
        {isFetchingNextPage && (
          <Loader2 className="w-6 h-6 text-zinc-400 animate-spin" />
        )}
      </div>
    </div>
  );
}
