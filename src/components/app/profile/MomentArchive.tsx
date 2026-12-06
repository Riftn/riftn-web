import { useId, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Archive, Eye, Film, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { useMatureContent } from '@/hooks/use-mature-content';
import { getStoryArchive } from '@/lib/api/dehub/stories';
import { formatCount } from '@/lib/feed-utils';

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
        const date = new Date(item.createdAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });
        const views = formatCount(item.viewCount ?? 0);
        return (
          <Link key={item.id} to={`/app/moment/${item.id}`} state={{ fromMomentArchive: true }}
            aria-label={`${date} · ${t('badgeMuseum.name.views', { defaultValue: '{{value}} views', value: views })}`}
            className="relative grid h-36 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-zinc-800 text-white">
            <Film aria-hidden />
            <span aria-hidden className="absolute inset-x-0 top-0 flex items-center gap-1 bg-gradient-to-b from-black/75 to-transparent px-2 pb-3 pt-1.5 text-xs font-semibold text-white">
              <Eye size={13} strokeWidth={2.4} />{formatCount(item.viewCount ?? 0)}
            </span>
            <span aria-hidden className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 pb-1.5 pt-4 text-[11px] font-semibold text-white">{date}</span>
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
