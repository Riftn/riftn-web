/**
 * Text Feed
 * =========
 * The phone "Text" tab: text-only posts, newest first, as the same cards the
 * Home feed shows. It took the Videos tab's place on phones once the Shorts
 * tab started showing wide videos too.
 *
 * @module components/app/feeds/TextFeed
 */

import { useNextPageAhead } from '@/hooks/use-next-page-ahead';
import { useHomePostFilter } from '@/hooks/use-home-post-filter';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import RefreshCw from '@/components/ui/cut-icons/refresh';
import { PostCard } from '@/components/app/cards/PostCard';
import { FeedCardSkeleton } from '@/components/app/cards/FeedCardSkeleton';
import { WindowedFeedItem } from '@/components/app/feeds/WindowedFeedItem';
import { useHoldFeedPlace } from '@/hooks/use-hold-feed-place';
import { useAutoRetryFeed } from '@/hooks/use-auto-retry-feed';
import { estimatePhoneRow, isPhoneFeed } from '@/lib/feed-row-estimate';
import { RetainedPostSurface } from '@/components/app/feeds/RetainedPostSurface';
import { FeedPostBgSlot } from '@/components/app/feeds/FeedPostBgSlot';
import { FeedBodySkeleton } from '@/components/app/PageSkeletons';
import { AppState } from '@/components/app/AppState';
import { useUnifiedFeed, mapToTextPost } from '@/hooks/use-unified-feed';
import { flattenFeedPages } from '@/lib/feed-pages';
import { usePrefetchLinkPreviews } from '@/hooks/use-prefetch-link-previews';

/** The frame Home gives each feed card, so themes style text posts the same here. */
function frameFor(id: string | number) {
  const frame = {
    'data-feed-item': true,
    'data-feed-token-id': id,
    'data-cinematic': 'post',
    className: 'rounded-2xl border border-white/[0.12] bg-white/[0.03] p-3',
  };
  return frame;
}

interface TextFeedProps {
  refreshKey?: number;
}

export function TextFeed({ refreshKey = 0 }: TextFeedProps) {
  const { t } = useTranslation();
  const publicPost = useHomePostFilter();
  const feed = useUnifiedFeed({
    postType: 'feed-simple',
    limit: 12,
    sortBy: 'createdAt',
    sortOrder: 'desc',
    status: 'all',
  });
  const { fetchNextPage, hasNextPage, isFetchingNextPage, refetch } = feed;

  const rows = useMemo(() => flattenFeedPages(feed.data?.pages).filter(publicPost), [feed.data, publicPost]);
  usePrefetchLinkPreviews(rows);
  const posts = useMemo(
    () => rows.map((item, index) => mapToTextPost(item, index)),
    [rows],
  );

  useEffect(() => {
    if (refreshKey > 0) refetch();
  }, [refreshKey, refetch]);

  // The server now and then answers with nothing: ask again before saying so.
  const { isAutoRetrying } = useAutoRetryFeed({ itemCount: posts.length, isLoading: feed.isLoading, isError: feed.isError, refetch });

  const holdPlace = useHoldFeedPlace();
  const loaderRef = useNextPageAhead({ hasNextPage, isFetchingNextPage, fetchNextPage, near: 600 });

  if (feed.isLoading || isAutoRetrying) return <FeedBodySkeleton words />;
  if (!posts.length) {
    return (
      <AppState
        icon={feed.isError ? 'notifications' : 'search'}
        title={feed.isError ? t('textFeed.errorTitle', 'Posts could not load') : t('textFeed.emptyTitle', 'No text posts yet')}
        description={feed.isError ? t('textFeed.errorBody', 'Try loading the text feed again.') : undefined}
        kind={feed.isError ? 'error' : 'empty'}
        size="page"
        primaryAction={feed.isError ? { label: t('common.tryAgain', 'Try again'), onClick: () => refetch(), icon: <RefreshCw /> } : undefined}
      />
    );
  }

  return (
    <div ref={holdPlace} data-feed-root data-text-feed className="flex flex-col gap-2 px-2 pb-2 sm:gap-3 sm:px-3 sm:pb-3">
      {posts.map((post, index) => (
        <WindowedFeedItem
          key={`text-${post.id}`}
          eager={index < 3}
          estimatedHeight={isPhoneFeed() ? estimatePhoneRow({ type: 'post', data: post }) : 320}
          vanishOnDislike={post.id}
          bones={<FeedCardSkeleton variant="text" />}
        >
          {/* Same frame the Home feed gives a text post, and the same move to its own page on tap. */}
          <RetainedPostSurface
            id={String(post.id)}
            frameProps={frameFor(post.id)}
          >
            <FeedPostBgSlot post={post}><PostCard post={post} /></FeedPostBgSlot>
          </RetainedPostSurface>
        </WindowedFeedItem>
      ))}
      <div ref={loaderRef} className="flex justify-center py-6">
        {isFetchingNextPage && <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />}
      </div>
    </div>
  );
}
