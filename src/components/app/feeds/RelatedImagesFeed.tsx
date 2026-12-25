/**
 * Related Images Feed Component
 * =============================
 * Displays an infinite scroll feed of recent images below the main image post.
 * Latest images with pagination (no ad slot on post pages).
 * 
 * @module components/app/feeds/RelatedImagesFeed
 */

import { CardFrost } from '@/components/app/feeds/CardFrost';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { searchNFTs } from '@/lib/api/dehub';
import { grownPage } from '@/lib/grown-page';
import { useNextPageAhead } from '@/hooks/use-next-page-ahead';
import { mapNFTToImagePost } from '@/hooks/use-dehub-feed';
import { memoizeFeedRow } from '@/lib/memoize-feed-row';
import { ImageCard } from '@/components/app/cards/ImageCard';
import { ProfileFormatFeed } from './ProfileFormatFeed';
import { usePostProfileFeedOrigin } from '@/lib/profile-feed-origin';
import { FeedCardSkeletonList } from '@/components/app/cards/FeedCardSkeleton';

const AD_POST_ID = '2008';
const ITEMS_PER_PAGE = 6;

/** Same row, same card props: a new page leaves the cards already there alone. */
const toImagePost = memoizeFeedRow(mapNFTToImagePost);

interface RelatedImagesFeedProps {
  /** Current image post ID to exclude from the feed */
  currentPostId: string;
}


/** Opened from a profile tab: that creator's next posts instead. */
export function RelatedImagesFeed(props: RelatedImagesFeedProps) {
  const origin = usePostProfileFeedOrigin(props.currentPostId);
  const related = <LatestImagesFeed {...props} />;
  return origin ? <ProfileFormatFeed origin={origin} currentPostId={props.currentPostId} fallback={related} /> : related;
}

function LatestImagesFeed({ currentPostId }: RelatedImagesFeedProps) {


  // Fetch latest images with pagination
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: imagesLoading,
  } = useInfiniteQuery({
    queryKey: ['related-images-feed', currentPostId],
    queryFn: async ({ pageParam = 0 }) => {
      const asked = grownPage(pageParam + 1, ITEMS_PER_PAGE);
      const response = await searchNFTs({
        sortMode: 'new',
        status: 'all',
        postType: 'feed-images',
        page: asked.page - 1,
        unit: asked.limit,
      });
      
      const rawData = (response as any).result || response.data || [];
      
      // Filter out current post and ad
      const filtered = rawData.filter((nft: any) => {
        const id = String(nft.tokenId || nft.id);
        return id !== currentPostId && id !== AD_POST_ID;
      });
      
      return {
        data: filtered,
        page: pageParam,
        hasMore: rawData.length >= asked.limit,
      };
    },
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.page + 1 : undefined,
    initialPageParam: 0,
    staleTime: 1000 * 60 * 5,
  });

  // Flatten all pages
  const images = data?.pages.flatMap((page) => 
    page.data.map((nft: any, index: number) => toImagePost(nft, index))
  ) || [];

  const loadMoreRef = useNextPageAhead({
    hasNextPage: !imagesLoading && images.length > 0 && hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    near: 200,
  });

  const isLoading = imagesLoading;

  if (isLoading && images.length === 0) {
    return (
      <div className="pt-[30px]"><FeedCardSkeletonList count={2} /></div>
    );
  }

  return (
    <div data-feed-root className="flex flex-col gap-4 pt-[30px]">
      {/* Latest Images */}
      {images.map((img) => (
        <div key={img.id} data-feed-item className="rounded-xl bg-white/[0.03] p-3">
          <CardFrost flush />
          <ImageCard post={img} />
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
