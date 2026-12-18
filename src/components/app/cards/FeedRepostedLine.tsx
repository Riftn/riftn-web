import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Repeat2 from '@/components/ui/cut-icons/repost';
import { getPostReposters } from '@/lib/api/dehub';
import { profilePath } from '@/lib/profile-path';

/**
 * Set by the Home feed around its cards. A card inside it shows who reposted
 * it in a small line above the creator row.
 *
 * /api/feed hands back each post once, keyed to its creator, with only the
 * repost count and the viewer's own repost state. Who reposted it is not in
 * the feed item, so the line reads it from the post's reposters list. That
 * covers every reposted card, whether or not the viewer follows the reposter;
 * someone the viewer follows is named first when there is one.
 */
export const FeedRepostLineContext = createContext(false);

interface FeedRepostedLineProps {
  tokenId?: string | number | null;
  repostCount?: number | null;
}

export function FeedRepostedLine({ tokenId, repostCount }: FeedRepostedLineProps) {
  const inFeed = useContext(FeedRepostLineContext);
  const { t } = useTranslation();
  const id = Number(tokenId);
  const active = inFeed && Number.isSafeInteger(id) && id > 0 && (repostCount ?? 0) > 0;

  const { data } = useQuery({
    queryKey: ['post-reposters-head', id],
    queryFn: () => getPostReposters(id, 1, 10),
    enabled: active,
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (!active) return null;
  const items = data?.items ?? [];
  const pick = items.find((item) => item.isFollowing) ?? items[0];
  if (!pick?.address) return null;

  const name = pick.displayName || pick.username || `${pick.address.slice(0, 6)}…${pick.address.slice(-4)}`;
  const to = pick.username ? profilePath(pick.username) : `/app/profile?id=${pick.address}`;

  return (
    <Link
      to={to}
      data-feed-reposted-by=""
      onClick={(event) => event.stopPropagation()}
      className="mb-2 inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-muted-foreground hover:underline"
    >
      <Repeat2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="truncate">{t('feed.repostedBy', { name })}</span>
    </Link>
  );
}
