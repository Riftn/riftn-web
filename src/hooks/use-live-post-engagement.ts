import { useQuery } from '@tanstack/react-query';
import { getNFTInfo } from '@/lib/api/dehub';
import { resolveDislikeCount, resolveLikeCount, resolveMyReaction, resolveReactionCounts } from '@/lib/engagement';
import type { LiveStream } from '@/types/feed.types';

/**
 * The post's own likes, reactions and comments for a card in the Live list.
 * The list describes the stream, whose own like count only covers the room.
 */
export function useLivePostEngagement(stream: LiveStream, enabled: boolean) {
  const tokenId = stream.tokenId;
  // Same key as the post page and shared-post cards.
  const { data: post } = useQuery({
    queryKey: ['single-post', tokenId],
    queryFn: () => getNFTInfo(tokenId as string),
    enabled: enabled && !!tokenId,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  const roomLikes = stream.isLive ? stream.likeCount : stream.postLikes ?? stream.likeCount;
  if (!post) {
    return {
      likeCount: roomLikes,
      dislikeCount: stream.dislikeCount,
      commentCount: stream.commentCount,
      reactionCounts: stream.reactionCounts,
      isLiked: stream.isLiked,
      isDisliked: stream.isDisliked,
      myReaction: stream.myReaction,
    };
  }
  const postLikes = resolveLikeCount(post);
  return {
    // On air, reactions land on the stream first.
    likeCount: stream.isLive ? Math.max(postLikes, roomLikes ?? 0) : postLikes,
    dislikeCount: resolveDislikeCount(post),
    commentCount: Math.max(post.commentCount ?? 0, (post as { liveChatCount?: number }).liveChatCount ?? 0),
    reactionCounts: resolveReactionCounts(post),
    isLiked: post.isLiked ?? stream.isLiked,
    isDisliked: post.isDisliked ?? stream.isDisliked,
    myReaction: resolveMyReaction(post),
  };
}
