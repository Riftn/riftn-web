/**
 * Related Videos Feed Component
 * =============================
 * Displays an infinite scroll feed of related videos below the main video.
 * Latest videos with pagination (no ad slot on post pages).
 * 
 * @module components/app/feeds/RelatedVideosFeed
 */

import { CardFrost } from '@/components/app/feeds/CardFrost';
import { useRef, useEffect, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { searchNFTs } from '@/lib/api/dehub';
import { mapNFTToVideoItem } from '@/hooks/use-dehub-feed';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { FeedListCard } from './FeedListCard';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { ProfileFormatFeed } from './ProfileFormatFeed';
import { usePostProfileFeedOrigin } from '@/lib/profile-feed-origin';

const AD_POST_ID = '2008';
const ITEMS_PER_PAGE = 10;

interface RelatedVideosFeedProps {
  /** Current video ID to exclude from the feed */
  currentVideoId: string;
  /** Optional scroll container ref for IntersectionObserver root (needed for fixed containers) */
  scrollContainerRef?: React.RefObject<HTMLElement>;
}


/** Opened from a profile tab: that creator's next posts instead. */
export function RelatedVideosFeed(props: RelatedVideosFeedProps) {
  const origin = usePostProfileFeedOrigin(props.currentVideoId);
  const related = <LatestVideosFeed {...props} />;
  return origin ? <ProfileFormatFeed origin={origin} currentPostId={props.currentVideoId} fallback={related} /> : related;
}

function LatestVideosFeed({ currentVideoId, scrollContainerRef }: RelatedVideosFeedProps) {
  const compact = useImmersiveDesktop()?.post;
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);


  // Fetch latest videos with pagination
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: videosLoading,
  } = useInfiniteQuery({
    queryKey: ['related-videos-feed', currentVideoId],
    queryFn: async ({ pageParam = 0 }) => {
      const response = await searchNFTs({
        sortMode: 'new',
        status: 'all',
        page: pageParam,
        unit: ITEMS_PER_PAGE,
      });
      
      const rawData = (response as any).result || response.data || [];
      
      // Filter out the current video and the old house ad post
      const filtered = rawData.filter((nft: any) => {
        const id = String(nft.tokenId || nft.id);
        return id !== currentVideoId && id !== AD_POST_ID;
      });
      
      // Only include videos (not images)
      const videos = filtered.filter((nft: any) => {
        const postType = nft.postType || nft.media_type;
        return postType === 'video' || nft.videoUrl;
      });
      
      return {
        data: videos,
        page: pageParam,
        hasMore: rawData.length >= ITEMS_PER_PAGE,
      };
    },
    getNextPageParam: (lastPage) => {
      if (lastPage.hasMore) {
        return lastPage.page + 1;
      }
      return undefined;
    },
    initialPageParam: 0,
    staleTime: 1000 * 60 * 5,
  });

  // Flatten all pages into a single array
  const videos = data?.pages.flatMap((page) => 
    page.data.map((nft: any, index: number) => mapNFTToVideoItem(nft, index))
  ) || [];

  // Infinite scroll observer
  const handleLoadMore = useCallback(() => {
    if (isFetchingRef.current || !hasNextPage || isFetchingNextPage || videosLoading) return;
    isFetchingRef.current = true;
    fetchNextPage().finally(() => {
      isFetchingRef.current = false;
    });
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, videosLoading]);

  useEffect(() => {
    // Don't attach observer until first page is loaded — prevents
    // endless prefetching when the sentinel is intersecting before
    // initial videos have rendered (iOS 15 Safari is especially eager).
    if (videosLoading || videos.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          handleLoadMore();
        }
      },
      {
        rootMargin: '200px',
        root: scrollContainerRef?.current || null,
        threshold: 0.01,
      }
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [handleLoadMore, scrollContainerRef, videosLoading, videos.length]);

  const isLoading = videosLoading;

  if (isLoading && videos.length === 0) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 text-zinc-400 animate-spin" />
      </div>
    );
  }

  return (
    <div data-feed-root className="flex flex-col gap-4 pt-[30px]">
      {/* Latest Videos */}
      {videos.map((video) => compact ? (
        <FeedListCard key={video.id} entry={{ type: 'video', data: video }} />
      ) : (
        <div key={video.id} data-feed-item className="rounded-xl bg-white/[0.03] p-3">
          <CardFrost flush />
          <VideoCard video={video} disableAutoplay />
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
