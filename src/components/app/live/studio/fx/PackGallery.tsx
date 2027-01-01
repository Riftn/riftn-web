/** Looks other creators share. Free to add, and a copy once added. */
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageTabs } from '@/components/app/page-kit/PageKit';
import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { PersonName } from '@/components/app/person/PersonName';
import { SETTINGS_FIELD_CLASS } from '@/components/app/settings/SettingsRow';
import { REPORT_REASONS, browsePacks, isMissing, moderatePack, reportPack, reportedPacks, takePack, type PackSort, type ReportReason, type SharedPack } from '@/lib/api/dehub/overlay-packs';
import { formatCount } from '@/lib/format-count';
import type { StudioFx } from '@/lib/live-overlay/fx/config';
import { TextButton } from './controls';
import { PackPreview, usePreviewKit } from './PackPreview';

export const galleryKey = ['overlay-packs'] as const;
const reviewKey = ['overlay-packs-review'] as const;
/** A search box over a handful of looks is only in the way. */
const ENOUGH = 4;

interface Props {
  fx: StudioFx;
  moderator: boolean;
  /** Put a look among the creator's own. */
  onAdd: (shared: SharedPack) => void;
}

export function PackGallery({ fx, moderator, onAdd }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const preview = usePreviewKit();
  const [sort, setSort] = useState<PackSort>('new');
  const [text, setText] = useState('');
  const q = useDeferredValue(text.trim());
  const found = useInfiniteQuery({
    queryKey: [...galleryKey, sort, q],
    queryFn: ({ pageParam }) => browsePacks(sort, q, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 60_000,
    retry: (count, err) => !isMissing(err) && count < 2,
  });
  const review = useQuery({ queryKey: reviewKey, queryFn: reportedPacks, enabled: moderator, staleTime: 30_000, retry: false });

  const take = useMutation({
    mutationFn: (card: SharedPack) => takePack(card.id),
    onSuccess: onAdd,
    onError: (err) => toast.error(t(isMissing(err) ? 'liveStudio.fx.gallery.gone' : 'liveStudio.fx.gallery.failed')),
  });
  const report = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: ReportReason }) => reportPack(id, reason),
    onSuccess: () => toast.success(t('liveStudio.fx.gallery.reported')),
    onError: () => toast.error(t('liveStudio.fx.gallery.failed')),
  });
  const judge = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'keep' | 'remove' }) => moderatePack(id, action),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reviewKey });
      void queryClient.invalidateQueries({ queryKey: galleryKey });
    },
    onError: () => toast.error(t('liveStudio.fx.gallery.failed')),
  });

  const cards = found.data?.pages.flatMap((p) => p.items) ?? [];
  const has = (card: SharedPack) => fx.packs.some((p) => p.from?.id === card.id);
  const by = (card: SharedPack) => (
    <span className="block truncate px-1 text-xs text-zinc-300">
      <PersonName address={card.creator.address} person={card.creator} handle />
      {card.imports > 0 && <> · {t('liveStudio.fx.gallery.added', { count: card.imports, n: formatCount(card.imports) })}</>}
    </span>
  );

  if (found.error && isMissing(found.error)) return <p className="text-sm text-zinc-300">{t('liveStudio.fx.gallery.soon')}</p>;
  const browsing = text !== '' || sort !== 'new' || cards.length >= ENOUGH;

  return (
    <div data-pack-gallery className="space-y-3">
      {!!review.data?.length && (
        <div className="border-b border-white/10 pb-4">
          <h3 className="mb-2 text-sm font-semibold text-white">{t('liveStudio.fx.gallery.review')}</h3>
          <ul className="divide-y divide-white/10">
            {review.data.map((card) => (
              <li key={card.id} className="flex items-center gap-3 py-2">
                <div className="w-28 flex-none"><PackPreview {...preview} pack={card.pack.base} own={card.pack} fonts={card.font ? [card.font] : undefined} /></div>
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-white">{card.pack.name}</span>
                  <span className="block truncate text-xs text-zinc-300">
                    {[...new Set(card.reasons.map((r) => r.reason))].map((r) => t(`liveStudio.fx.gallery.reasons.${r}`, r)).join(', ')}
                  </span>
                  <TextButton disabled={judge.isPending} label={`${t('liveStudio.fx.gallery.keep')}: ${card.pack.name}`} onClick={() => judge.mutate({ id: card.id, action: 'keep' })}>{t('liveStudio.fx.gallery.keep')}</TextButton>
                  <TextButton disabled={judge.isPending} label={`${t('liveStudio.fx.gallery.takeDown')}: ${card.pack.name}`} onClick={() => judge.mutate({ id: card.id, action: 'remove' })}>{t('liveStudio.fx.gallery.takeDown')}</TextButton>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {browsing && (
        <div className="flex flex-wrap items-center gap-2">
          <PageTabs size="sm" value={sort} onChange={setSort} tabs={(['new', 'top'] as const).map((id) => ({ id, label: t(`liveStudio.fx.gallery.${id}`) }))} />
          <Input type="search" value={text} maxLength={40} aria-label={t('liveStudio.fx.gallery.search')} placeholder={t('liveStudio.fx.gallery.search')} onChange={(e) => setText(e.target.value)} className={`${SETTINGS_FIELD_CLASS} min-w-40 flex-1`} />
        </div>
      )}
      {found.isLoading ? (
        <PageTilesLoading tiles={4} tile="aspect-[3/2] rounded-xl" label={t('common.loading')} />
      ) : found.isError && !cards.length ? (
        <LoadFailed onRetry={() => found.refetch()} busy={found.isFetching} />
      ) : !cards.length ? (
        <p className="text-sm text-zinc-300">{t(q ? 'liveStudio.fx.gallery.none' : 'liveStudio.fx.gallery.empty')}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {cards.map((card) => (
            <div key={card.id} data-shared-pack={card.id} className="min-w-0">
              <PackPreview {...preview} pack={card.pack.base} own={card.pack} fonts={card.font ? [card.font] : undefined} />
              <span className="block truncate px-1 pt-1.5 text-sm font-medium text-white">{card.pack.name}</span>
              {by(card)}
              {!card.mine && (
                <div className="flex flex-wrap px-1">
                  <TextButton disabled={has(card) || take.isPending} label={`${t('liveStudio.fx.gallery.add')}: ${card.pack.name}`} onClick={() => take.mutate(card)}>
                    {t(has(card) ? 'liveStudio.fx.gallery.have' : 'liveStudio.fx.gallery.add')}
                  </TextButton>
                  <DropdownMenu>
                    <DropdownMenuTrigger aria-label={`${t('liveStudio.fx.gallery.report')}: ${card.pack.name}`} className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-zinc-300 [@media(hover:hover)]:hover:text-white">
                      {t('liveStudio.fx.gallery.report')}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {REPORT_REASONS.map((reason) => (
                        <DropdownMenuItem key={reason} onSelect={() => report.mutate({ id: card.id, reason })} className="min-h-11 text-sm font-medium">
                          {t(`liveStudio.fx.gallery.reasons.${reason}`)}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {found.hasNextPage && (
        <Button variant="outline" disabled={found.isFetchingNextPage} onClick={() => void found.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  );
}
