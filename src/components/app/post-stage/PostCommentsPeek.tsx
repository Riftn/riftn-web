import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthorThread } from '@/hooks/use-author-thread';
import { getNFTCommentPage } from '@/lib/api/dehub';
import { useCommentCount } from '@/lib/comment-count-store';
import { mapApiComment } from '@/lib/comment-mapper';
import { useFocusComment } from '@/lib/focus-comment';
import { formatCount } from '@/lib/format-count';
import { initialOf } from '@/lib/person-name';

/**
 * The way into a phone post's comments: the number of them and the first one.
 * The list itself opens in a drawer over the post (PostCommentsSplit). It used
 * to lie on the page, where the docked typing box and the bottom bar cut
 * through it and comments ran on behind them.
 */
export function PostCommentsPeek({ tokenId, knownCount, authorAddress, openNow, disabled, onOpen }: {
  tokenId: string;
  knownCount: number;
  /** Text posts: the author's own thread is already on the page above this. */
  authorAddress?: string;
  /** Arrived for the comments (a notification, a shared link). */
  openNow: boolean;
  /** The creator turned comments off: with none to read there is nothing to open. */
  disabled?: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const focusCommentId = useFocusComment(tokenId);
  const count = useCommentCount(tokenId, knownCount);
  const thread = useAuthorThread(authorAddress ? tokenId : undefined, authorAddress, walletAddress);
  // The drawer's own first page, under the drawer's own key: it opens with the
  // comments already in it.
  const { data } = useInfiniteQuery({
    queryKey: ['comments', tokenId, walletAddress, focusCommentId ?? null, ''],
    queryFn: ({ pageParam }) => getNFTCommentPage(tokenId, pageParam as number, 20, walletAddress?.toLowerCase(),
      pageParam === 0 ? focusCommentId : undefined, []),
    initialPageParam: 0,
    getNextPageParam: (last, all) => last.hasMore ? all.length : undefined,
    staleTime: 30000,
    enabled: count > 0,
  });
  const first = useMemo(() => data?.pages[0]?.items.map(mapApiComment)
    .find(comment => comment.text.trim() && !comment.hiddenByCreator && !thread.entryIds.has(comment.id)), [data, thread.entryIds]);

  // A link to one of the author's own thread entries stays on the page: that
  // entry is part of the post, not a comment in the drawer.
  const ready = openNow && !thread.isLoading;
  const inThread = !!focusCommentId && thread.entryIds.has(focusCommentId);
  useEffect(() => {
    if (ready && !inThread) onOpen();
    // Once per arrival, not again when the drawer is closed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, inThread]);

  if (disabled && !count) return null;
  const name = first ? first.displayName || first.username : '';
  return (
    <button type="button" data-comments-peek data-no-navigate onClick={() => onOpen()} className="block w-full text-start">
      <span className="flex items-center gap-1.5">
        <span className="text-[15px] font-semibold text-white">{t('postStage.comments', 'Comments')}</span>
        {count > 0 && <span className="text-[13px] tabular-nums text-zinc-400">{formatCount(count)}</span>}
        <ChevronRight className="ms-auto h-4 w-4 shrink-0 text-zinc-400 rtl:rotate-180" />
      </span>
      {count > 0 ? (
        // Its line is there from the start, so nothing under it moves when the comment lands.
        <span className="mt-2 flex h-6 min-w-0 items-center gap-2">
          {first && (
            <>
              <Avatar className="h-6 w-6 shrink-0">
                {first.avatar && <AvatarImage src={first.avatar} className="object-cover" />}
                <AvatarFallback className="bg-white/10 text-[11px]">{initialOf(name)}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 truncate text-[13px] text-zinc-300">{first.text}</span>
            </>
          )}
        </span>
      ) : (
        <span className="mt-1 block text-[13px] text-zinc-400">{t('features.addComment', 'Add a comment...')}</span>
      )}
    </button>
  );
}
