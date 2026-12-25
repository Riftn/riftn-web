/**
 * Related Videos Feed Component
 * =============================
 * Displays an infinite scroll feed of related videos below the main video.
 * Latest videos with pagination (no ad slot on post pages).
 * 
 * @module components/app/feeds/RelatedVideosFeed
 */

import { CardFrost } from '@/components/app/feeds/CardFrost';
import { useNextPageAhead } from '@/hooks/use-next-page-ahead';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { searchNFTs } from '@/lib/api/dehub';
import { grownPage } from '@/lib/grown-page';
import { mapNFTToVideoItem } from '@/hooks/use-dehub-feed';
import { memoizeFeedRow } from '@/lib/memoize-feed-row';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { FeedListCard } from './FeedListCard';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { ProfileFormatFeed } from './ProfileFormatFeed';
import { usePostProfileFeedOrigin } from '@/lib/profile-feed-origin';
import { FeedCardSkeletonList } from '@/components/app/cards/FeedCardSkeleton';

const AD_POST_ID = '2008';
const ITEMS_PER_PAGE = 10;

/** Same row, same card props: a new page leaves the cards already there alone. */
const toVideoItem = memoizeFeedRow(mapNFTToVideoItem);

interface RelatedVideosFeedProps {
  /** Current video ID to exclude from the feed */
  currentVideoId: string;
  /** Optional scroll container ref for IntersectionObserver root (needed for fixed containers) */
}


/** Opened from a profile tab: that creator's next posts instead. */
export function RelatedVideosFeed(props: RelatedVideosFeedProps) {
  const origin = usePostProfileFeedOrigin(props.currentVideoId);
  const related = <LatestVideosFeed {...props} />;
  return origin ? <ProfileFormatFeed origin={origin} currentPostId={props.currentVideoId} fallback={related} /> : related;
}

function LatestVideosFeed({ currentVideoId }: RelatedVideosFeedProps) {
  const compact = useImmersiveDesktop()?.post;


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
      const asked = grownPage(pageParam + 1, ITEMS_PER_PAGE);
      const response = await searchNFTs({
        sortMode: 'new',
        status: 'all',
        page: asked.page - 1,
        unit: asked.limit,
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
        hasMore: rawData.length >= asked.limit,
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
    page.data.map((nft: any, index: number) => toVideoItem(nft, index))
  ) || [];

  // Watched only once the first page is there: an end already in view before
  // that asked for page after page (iOS 15 Safari is especially eager).
  const loadMoreRef = useNextPageAhead({
    hasNextPage: hasNextPage && !videosLoading && videos.length > 0, isFetchingNextPage, fetchNextPage, near: 200,
  });

  const isLoading = videosLoading;

  if (isLoading && videos.length === 0) {
    return (
      <div className="pt-[30px]"><FeedCardSkeletonList count={2} /></div>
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
