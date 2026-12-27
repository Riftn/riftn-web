import { formatCount } from '@/lib/format-count';
import { useId, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Check, Eye, Film, Heart, Lock, MessageCircle, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { useMatureContent } from '@/hooks/use-mature-content';
import { getStoryArchive, momentStill, setArchiveCover, type StoryItem } from '@/lib/api/dehub/stories';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';

/**
 * Moment archive on your own profile: a round bubble like a Moment ring with a
 * cover you pick (newest moment until you do), and a row of photo tiles of
 * every moment you ever shared. Only you see it.
 */
export function MomentArchive({ profileAddress }: { profileAddress: string }) {
  const { walletAddress, isAuthenticated } = useAuth();
  const address = walletAddress?.toLowerCase();
  if (!isAuthenticated || !address || profileAddress.toLowerCase() !== address) return null;
  return <OwnArchive address={address} />;
}

function OwnArchive({ address }: { address: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const privacyDescriptionId = useId();
  const { showMatureContent } = useMatureContent();
  const kidsMode = useKidsModeLock();
  const canSeeMature = showMatureContent && !kidsMode;
  const queryClient = useQueryClient();
  const coverKey = ['moment-archive-cover', address, canSeeMature];
  const cover = useQuery({
    queryKey: coverKey,
    queryFn: async () => {
      const page = await getStoryArchive(undefined, 1);
      const usable = (item?: StoryItem | null) => item && item.address.toLowerCase() === address && (!item.isMature || canSeeMature) ? item : null;
      return { hasItems: page.items.length > 0, picked: usable(page.cover), newest: usable(page.items[0]) };
    },
    staleTime: 60_000,
    retry: false,
  });
  const shown = cover.data?.picked ?? cover.data?.newest ?? null;
  const still = momentStill(shown);
  const pick = useMutation({
    mutationFn: (id: string | null) => setArchiveCover(id),
    onSuccess: ({ cover: picked }) => {
      queryClient.setQueryData(coverKey, { ...cover.data, picked });
      setPicking(false);
      toast.success(t('stories.archiveCoverSaved', { defaultValue: 'Archive cover saved' }));
    },
    onError: () => toast.error(t('stories.archiveCoverFailed', { defaultValue: "Couldn't save the cover. Try again." })),
  });
  if (!cover.data?.hasItems) return null;
  const title = t('stories.momentArchive', { defaultValue: 'Story archive' });

  return (
    <section className="mt-3" data-moment-archive>
      <div className="flex items-center gap-3">
        <button type="button" aria-expanded={open} aria-describedby={privacyDescriptionId} aria-label={title}
          onClick={() => { setOpen(!open); setPicking(false); }}
          className="flex min-h-11 items-center gap-3 rounded-xl pr-2 text-left transition-transform active:scale-[0.97]">
          <span aria-hidden className="relative grid size-14 shrink-0 place-items-center rounded-full p-[2px]"
            style={{ background: 'var(--tint-accent, rgba(255,255,255,.7))' }}>
            <span className="grid size-full place-items-center overflow-hidden rounded-full border-2 border-[hsl(var(--background))] bg-zinc-800" data-keep-dark>
              {still ? <img src={still} alt="" draggable={false} className="size-full object-cover" /> : <Archive size={20} className="text-white" />}
            </span>
          </span>
          <span className="flex flex-col">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold">
              {title}
              <Lock aria-hidden size={12} className="shrink-0 opacity-60" />
            </span>
            <span className="text-xs opacity-70">{t('stories.archiveOnlyYou', { defaultValue: 'Only you can see this' })}</span>
          </span>
        </button>
        <span hidden id={privacyDescriptionId}>{t('stories.archiveOnlyYou', { defaultValue: 'Only you can see this' })}</span>
        {open && (
          <KitButton variant="quiet" className="ml-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap" aria-pressed={picking} onClick={() => setPicking(!picking)}>
            {picking ? null : <Pencil aria-hidden size={14} />}
            {picking ? t('common.cancel', { defaultValue: 'Cancel' }) : t('stories.changeCover', { defaultValue: 'Change cover' })}
          </KitButton>
        )}
      </div>
      {open && picking && (
        <p className="mt-2 text-xs opacity-80" role="status">
          {t('stories.pickCoverHint', { defaultValue: 'Tap a story to use it as your cover.' })}
          {cover.data?.picked && (
            <button type="button" className="ml-2 font-semibold underline" disabled={pick.isPending} onClick={() => pick.mutate(null)}>
              {t('stories.useNewestCover', { defaultValue: 'Use newest' })}
            </button>
          )}
        </p>
      )}
      {open && (
        <ArchiveItems address={address} canSeeMature={canSeeMature} picking={picking} coverId={shown?.id ?? null}
          saving={pick.isPending} onPick={id => pick.mutate(id)} />
      )}
    </section>
  );
}

function ArchiveItems({ address, canSeeMature, picking, coverId, saving, onPick }: {
  address: string;
  canSeeMature: boolean;
  picking: boolean;
  coverId: string | null;
  saving: boolean;
  onPick: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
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
    <div className="flex items-start gap-2 overflow-x-auto py-2">
      {items.map(item => {
        const created = new Date(item.createdAt);
        const date = created.toLocaleDateString(i18n.language);
        const day = created.toLocaleDateString(i18n.language, { day: 'numeric' });
        const month = created.toLocaleDateString(i18n.language, { month: 'short' });
        const stats = ([
          [Eye, item.viewCount, t('stories.viewsCount', { count: item.viewCount ?? 0, formatted: formatCount(item.viewCount ?? 0) })],
          [Heart, item.likeCount, t('postInfo.likes', { defaultValue: 'Likes' })],
          [MessageCircle, item.replyCount, t('stories.replies')],
        ] as const).filter(([, count]) => typeof count === 'number');
        const label = [date, ...stats.map(([Icon, count, l]) => Icon === Eye ? l : l + ' ' + formatCount(count))].join(', ');
        const still = momentStill(item);
        const isCover = item.id === coverId;
        const face = (
          <>
            {still
              ? <img src={still} alt="" loading="lazy" draggable={false} className="absolute inset-0 size-full object-cover" />
              : <Film aria-hidden size={22} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/70" />}
            <span className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 to-transparent" aria-hidden />
            <span className="absolute left-2 top-2 flex flex-col items-center rounded-lg px-1.5 py-1 text-[13px] font-bold leading-none text-white" style={{ background: 'rgba(0,0,0,.6)' }} aria-hidden>
              {day}<span className="mt-0.5 text-[11px] font-semibold opacity-85">{month}</span>
            </span>
            <span className="absolute bottom-2 left-2 right-2 flex items-center gap-2 text-[11px] font-semibold tabular-nums text-white">
              {stats.slice(0, 1).map(([Icon, count, l]) => (
                <span key={l} title={String(count)} className="flex items-center gap-1"><Icon aria-hidden size={12} />{formatCount(count)}</span>
              ))}
            </span>
            {picking && isCover && (
              <span aria-hidden className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-white text-black"><Check size={13} strokeWidth={3} /></span>
            )}
          </>
        );
        const tile = 'relative block h-[170px] w-24 shrink-0 overflow-hidden rounded-xl bg-zinc-900 transition-transform active:scale-[0.97]';
        return picking ? (
          <button key={item.id} type="button" aria-label={label} aria-pressed={isCover} disabled={saving} data-keep-dark
            onClick={() => onPick(item.id)}
            className={tile + (isCover ? ' ring-2 ring-inset ring-white' : ' opacity-90')}>
            {face}
          </button>
        ) : (
          <Link key={item.id} to={`/app/moment/${item.id}`} state={{ fromMomentArchive: true }} aria-label={label} data-keep-dark className={tile}>
            {face}
          </Link>
        );
      })}
      {archive.isLoading && <PageTilesLoading tiles={4} tile="h-[170px] w-24 shrink-0 rounded-xl" label={t('common.loading')} className="flex gap-2" />}
      {!items.length && archive.isSuccess && <span className="self-center">{t('nftMarket.noActivity')}</span>}
      {archive.isError || archive.hasNextPage ? (
        <button type="button" disabled={archive.isFetching} className="shrink-0 self-center rounded-lg px-3 py-2"
          onClick={() => archive.hasNextPage ? void archive.fetchNextPage() : void archive.refetch()}>
          {t(archive.isError ? 'common.retry' : 'common.loadMore')}
        </button>
      ) : null}
    </div>
  );
}
