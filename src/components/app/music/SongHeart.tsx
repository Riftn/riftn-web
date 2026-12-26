import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { reactToPost, voteOnPost } from '@/lib/api/dehub';
import { getVoteCache, patchFeedCaches, setVoteCache } from '@/lib/vote-cache';
import type { VideoItem } from '@/types/feed.types';

/** Like the song on the deck. Shares its vote with the post's own heart. */
export function SongHeart({ item }: { item: VideoItem }) {
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const queryClient = useQueryClient();
  const known = () => getVoteCache(item.id)?.isLiked ?? !!item.isLiked;
  const [liked, setLiked] = useState(known);
  const sending = useRef(false);
  useEffect(() => { setLiked(getVoteCache(item.id)?.isLiked ?? !!item.isLiked); }, [item.id, item.isLiked]);

  const toggle = async () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    const tokenId = parseInt(item.id, 10);
    if (sending.current || Number.isNaN(tokenId)) return;
    sending.current = true;
    const before = getVoteCache(item.id);
    const base = {
      isLiked: liked,
      isDisliked: before?.isDisliked ?? !!item.isDisliked,
      myReaction: before?.myReaction ?? (liked ? 'like' as const : null),
      likeCount: before?.likeCount ?? item.likeCount ?? 0,
      dislikeCount: before?.dislikeCount ?? item.dislikeCount ?? 0,
      reactionCounts: before?.reactionCounts ?? item.reactionCounts ?? undefined,
    };
    const next = { ...base, isLiked: !liked, isDisliked: false, myReaction: liked ? null : 'like' as const, likeCount: Math.max(0, base.likeCount + (liked ? -1 : 1)) };
    setLiked(!liked);
    const settle = setVoteCache(item.id, next);
    patchFeedCaches(queryClient, item.id, next);
    try {
      // Sending the reaction already held is what removes it, whichever one it is.
      if (liked && base.myReaction && base.myReaction !== 'like') await reactToPost({ tokenId, reaction: base.myReaction });
      else await voteOnPost({ tokenId, voteType: 'for' });
      settle();
    } catch {
      setLiked(liked);
      setVoteCache(item.id, base, true);
      patchFeedCaches(queryClient, item.id, base);
      toast.error(t('copy.520424cf959c', { defaultValue: 'Failed to react. Please try again.' }));
    } finally {
      sending.current = false;
    }
  };

  return (
    <button type="button" data-audio-deck-key data-deck-heart aria-pressed={liked} aria-label={t('music.likeSong', { defaultValue: 'Like this song' })} onClick={() => void toggle()}>
      <Heart />
    </button>
  );
}
