import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Repeat2 from '@/components/ui/cut-icons/repost';
import { useAuth } from '@/contexts/AuthContext';
import { getPostReposters } from '@/lib/api/dehub';
import { profilePath } from '@/lib/profile-path';
import { useSessionRepost } from '@/lib/repost-cache';

interface FeedRepostedLineProps {
  tokenId?: string | number | null;
  repostCount?: number | null;
  /** The viewer's own repost state, as the feed item carries it. */
  isReposted?: boolean;
}

/**
 * The small "X reposted" line the Home feed puts above a card, outside its frame.
 *
 * /api/feed hands back each post once, keyed to its creator, with only the
 * repost count and the viewer's own repost state. Who else reposted it is read
 * from the post's reposters list. The viewer's own repost comes first and says
 * "You reposted"; then someone they follow, then anyone.
 */
export function FeedRepostedLine({ tokenId, repostCount, isReposted }: FeedRepostedLineProps) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const justNow = useSessionRepost(String(tokenId ?? ''));
  const id = parseInt(String(tokenId ?? ''), 10);
  const valid = Number.isSafeInteger(id) && id > 0;
  const mineKnown = !!walletAddress && (justNow ?? !!isReposted);
  const active = valid && !mineKnown && (repostCount ?? 0) > 0;

  const { data, isLoading } = useQuery({
    queryKey: ['post-reposters-head', id],
    queryFn: () => getPostReposters(id, 1, 10),
    enabled: active,
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (!valid || (!mineKnown && !active)) return null;
  const me = walletAddress?.toLowerCase();
  const items = data?.items ?? [];
  const isMe = (address?: string) => !!me && address?.toLowerCase() === me;
  const mine = mineKnown || (justNow !== false && items.some((item) => isMe(item.address)));
  const others = items.filter((item) => !isMe(item.address));
  const pick = mine ? null : others.find((item) => item.isFollowing) ?? others[0];
  if (!mine && !pick?.address) {
    // Hold the line's place while the name loads, or it pushes the post down.
    return isLoading ? <div aria-hidden="true" className="mb-1.5 text-xs font-medium">&nbsp;</div> : null;
  }

  const to = !pick ? '/app/profile' : pick.username ? profilePath(pick.username) : `/app/profile?id=${pick.address}`;
  const label = pick
    ? t('feed.repostedBy', { name: pick.displayName || pick.username || `${pick.address.slice(0, 6)}…${pick.address.slice(-4)}` })
    : t('feed.youReposted', { defaultValue: 'You reposted' });

  return (
    <Link
      to={to}
      data-feed-reposted-by=""
      onClick={(event) => event.stopPropagation()}
      className="mb-1.5 flex w-fit max-w-full items-center gap-1.5 px-3 text-xs font-medium text-muted-foreground hover:underline"
    >
      <Repeat2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </Link>
  );
}
