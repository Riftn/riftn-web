import { cloneElement, lazy, Suspense, useSyncExternalStore, type ReactElement } from 'react';
import { feedPostBgEnabled, mayHavePostBg, subscribeFeedPostBg } from '@/lib/feed-post-bg-setting';
import type { TextPost } from '@/types/feed.types';

const FeedPostBg = lazy(() => import('./FeedPostBg'));

/**
 * Puts a feed text post on its creator's backdrop when the reader turned on
 * "Post backgrounds in feeds". Off (the default) it renders the card as is.
 */
export function FeedPostBgSlot({ post, children, onOpenComments }: {
  post: TextPost;
  children: ReactElement;
  /** The retained post surface hands this to its child; pass it on to the card. */
  onOpenComments?: unknown;
}) {
  const on = useSyncExternalStore(subscribeFeedPostBg, feedPostBgEnabled, () => false);
  const card = onOpenComments === undefined
    ? children
    : cloneElement(children as ReactElement<{ onOpenComments?: unknown }>, { onOpenComments });
  if (!on || !mayHavePostBg(post)) return card;
  return (
    <Suspense fallback={card}>
      <FeedPostBg post={post}>{card}</FeedPostBg>
    </Suspense>
  );
}
