import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import AddAccount from '@/components/ui/cut-icons/add-account';
import Check from '@/components/ui/cut-icons/check';
import { useAuth } from '@/contexts/AuthContext';
import { toggleFollowFor, useFollow } from '@/hooks/use-follow';
import { useFollowStatus } from '@/hooks/use-follow-status';
import { useProfileFeedContext } from '@/lib/profile-feed-origin';
import { cn } from '@/lib/utils';
import { cornerDrop, HEADER_ICON_SIZE, headGap } from './PostHeaderOptionsButton';

/** How long the tick stays after a tap, and how long the icon takes to fade. */
const TICK_MS = 1100;
const FADE_MS = 200;

interface PostFollowIconProps {
  creatorId?: string;
  name: string;
  /** The parent's flex gap, and whether the dots come next (or another icon). */
  rowGap: number;
  beforeDots: boolean;
  /** Off where the dots sit in a row rather than in the card's corner. */
  corner?: boolean;
}

/**
 * Follow from the feed: a quiet icon beside the three dots, only on people the
 * viewer doesn't follow. A tap shows a tick, then it goes away. A profile has
 * its own Follow button, and an opened post has PostFollowButton.
 */
export function PostFollowIcon(props: PostFollowIconProps) {
  const { walletAddress } = useAuth();
  const onProfile = useProfileFeedContext();
  const { creatorId } = props;
  if (!walletAddress || !creatorId || onProfile || creatorId.toLowerCase() === walletAddress.toLowerCase()) return null;
  return <FollowIcon key={creatorId} {...props} creatorId={creatorId} />;
}

function FollowIcon({ creatorId, name, rowGap, beforeDots, corner = true }: PostFollowIconProps & { creatorId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: status } = useFollowStatus(creatorId);
  const { isFollowing: override } = useFollow(creatorId);
  const offered = !!status && !(override ?? status.isFollowing) && !(override === undefined && status.isFollowRequestPending);
  const [ticked, setTicked] = useState(false);
  const [mounted, setMounted] = useState(offered);
  const timer = useRef<number | undefined>(undefined);
  const visible = offered || ticked;

  useEffect(() => {
    if (visible) { setMounted(true); return; }
    const gone = window.setTimeout(() => setMounted(false), FADE_MS);
    return () => window.clearTimeout(gone);
  }, [visible]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!visible && !mounted) return null;
  const Glyph = offered && !ticked ? AddAccount : Check;
  return (
    <button
      type="button"
      data-head-follow=""
      onClick={(event) => {
        event.stopPropagation();
        if (!offered || ticked) return;
        setTicked(true);
        timer.current = window.setTimeout(() => setTicked(false), TICK_MS);
        void toggleFollowFor(queryClient, creatorId, false, {
          name,
          // The tick says it; only a request that waits for a yes needs words.
          silent: true,
          onSuccess: (following) => {
            if (!following) toast.success(t('follow.requestSentTo', { name, defaultValue: 'Follow request sent to {{name}}' }));
          },
        }).then((done) => { if (!done) setTicked(false); });
      }}
      aria-label={t('whySeeing.moreCreatorHint', { name, defaultValue: 'Follow {{name}}' })}
      className={cn(
        'relative shrink-0 text-zinc-400 transition-[color,opacity] duration-200 after:absolute after:-inset-x-1.5 after:-inset-y-3 [@media(hover:hover)]:hover:text-white active:scale-95 [&:has(+[data-post-shop])]:!mr-[var(--shop-gap)]',
        // A touch quieter than the dots; the tick is as bright as they are.
        !visible ? 'opacity-0' : ticked ? 'opacity-100' : 'opacity-70 [@media(hover:hover)]:hover:opacity-100',
      )}
      style={{ ['--shop-gap' as string]: `${headGap(rowGap, false)}px`, marginRight: corner ? headGap(rowGap, beforeDots) : 14 - rowGap }}
    >
      <Glyph
        data-corner-dots={corner ? '' : undefined}
        style={{ width: HEADER_ICON_SIZE, height: HEADER_ICON_SIZE, translate: corner ? `0 ${cornerDrop(HEADER_ICON_SIZE)}px` : undefined }}
      />
    </button>
  );
}
