import { formatCount } from '@/lib/format-count';
import { useId, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Archive, Film, Lock, Eye, Heart, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { useMatureContent } from '@/hooks/use-mature-content';
import { getStoryArchive } from '@/lib/api/dehub/stories';

export function MomentArchive({ profileAddress }: { profileAddress: string }) {
  const { walletAddress, isAuthenticated } = useAuth();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const privacyDescriptionId = useId();
  const address = walletAddress?.toLowerCase();
  if (!isAuthenticated || !address || profileAddress.toLowerCase() !== address) return null;

  return (
    <section className="mt-3">
      <button type="button" aria-expanded={open} aria-describedby={privacyDescriptionId} onClick={() => setOpen(!open)}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 font-medium hover:bg-white/10">
        <Archive aria-hidden size={17} />
        {t('stories.momentArchive', { defaultValue: 'Moment archive' })}
        <Lock aria-hidden size={12} className="shrink-0 opacity-60" />
      </button>
      <span hidden id={privacyDescriptionId}>{t('stories.archiveOnlyYou', { defaultValue: 'Only you can see this' })}</span>
      {open && <ArchiveItems address={address} />}
    </section>
  );
}

function ArchiveItems({ address }: { address: string }) {
  const { t, i18n } = useTranslation();
  const { showMatureContent } = useMatureContent();
  const kidsMode = useKidsModeLock();
  const canSeeMature = showMatureContent && !kidsMode;
  const archive = useInfiniteQuery({
    queryKey: ['moment-archive', address, canSeeMature],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => getStoryArchive(pageParam),
    getNextPageParam: page => page.next ?? undefined,
    gcTime: 0,
    retry: false,
  });
  const items = archive.data?.pages.flatMap(page => page.items)
    .filter(item => item.address.toLowerCase() === address && (!item.isMature || canSeeMature)) ?? [];
  return (
    <div className="flex items-center gap-2 overflow-x-auto py-2">
      {items.map(item => {
        const date = new Date(item.createdAt).toLocaleDateString(i18n.language);
        const stats = ([
          [Eye, item.viewCount, t('stories.viewsCount', { formatted: item.viewCount })],
          [Heart, item.likeCount, t('postInfo.likes', { defaultValue: 'Likes' })],
          [MessageCircle, item.replyCount, t('stories.replies')],
        ] as const).filter(([, count]) => typeof count === 'number');
        return (
          <Link key={item.id} to={`/app/moment/${item.id}`} state={{ fromMomentArchive: true }} aria-label={[date, ...stats.map(([Icon, count, label]) => Icon === Eye ? label : label + ' ' + count)].join(', ')}
            data-keep-dark className="flex min-w-36 shrink-0 flex-col gap-2 rounded-2xl bg-zinc-900 p-4 text-sm font-semibold tabular-nums text-white">
            <span className="font-bold">{date}</span>
            {stats.map(([Icon, count, label]) => (
              <span key={label} title={String(count)} className="flex items-center gap-2"><Icon aria-hidden size={16} />{formatCount(count)}</span>
            ))}
            {!stats.length && <Film aria-hidden />}
          </Link>
        );
      })}
      {archive.isLoading && <span role="status">{t('common.loading')}</span>}
      {!items.length && archive.isSuccess && <span>{t('nftMarket.noActivity')}</span>}
      {archive.isError || archive.hasNextPage ? (
        <button type="button" disabled={archive.isFetching} className="shrink-0 rounded-lg px-3 py-2"
          onClick={() => archive.hasNextPage ? void archive.fetchNextPage() : void archive.refetch()}>
          {t(archive.isError ? 'common.retry' : 'common.loadMore')}
        </button>
      ) : null}
    </div>
  );
}
