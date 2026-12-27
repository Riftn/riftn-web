import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Film, Star, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { askConfirm } from '@/lib/ask';
import { getStoryArchive, momentStill, type StoryItem } from '@/lib/api/dehub/stories';
import { deleteHighlight, HIGHLIGHT_NAME_MAX, HIGHLIGHT_STORIES_MAX, saveHighlight, type StoryHighlight } from '@/lib/api/dehub/story-highlights';
import { cn } from '@/lib/utils';

/** Name a highlight and tap the stories that go in it. */
export default function HighlightEditor({ address, highlight, canSeeMature, onClose }: {
  address: string;
  highlight: StoryHighlight | null;
  canSeeMature: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(highlight?.title ?? '');
  const [picked, setPicked] = useState<string[]>(highlight?.storyIds ?? []);
  const archive = useInfiniteQuery({
    queryKey: ['moment-archive', address, canSeeMature, 'highlights'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => getStoryArchive(pageParam),
    getNextPageParam: page => page.next ?? undefined,
    gcTime: 0,
    retry: false,
  });
  const items = archive.data?.pages.flatMap(page => page.items).filter(item => item.status === 'ready' && (!item.isMature || canSeeMature)) ?? [];

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: ['story-highlights', address] });
    onClose();
  };
  const save = useMutation({
    mutationFn: () => saveHighlight(highlight?.id ?? null, { title: title.trim(), storyIds: picked }),
    onSuccess: done,
    onError: () => toast.error(t('stories.highlightSaveFailed', { defaultValue: "Couldn't save it. Try again." })),
  });
  const remove = useMutation({
    mutationFn: () => deleteHighlight(highlight!.id),
    onSuccess: done,
    onError: () => toast.error(t('stories.highlightSaveFailed', { defaultValue: "Couldn't save it. Try again." })),
  });
  const askRemove = async () => {
    if (await askConfirm(t('stories.highlightDeleteAsk', { defaultValue: 'Delete this highlight?' }), { action: t('common.delete'), danger: true })) remove.mutate();
  };
  const busy = save.isPending || remove.isPending;
  const toggle = (id: string) => setPicked(all => all.includes(id) ? all.filter(one => one !== id) : all.length < HIGHLIGHT_STORIES_MAX ? [...all, id] : all);

  return (
    <Drawer open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DrawerContent column glass className="max-h-[88dvh]" data-highlight-editor>
        <DrawerHeader className="px-4 pb-2 text-left">
          <DrawerTitle className="text-white">
            {highlight ? t('stories.highlightEdit', { defaultValue: 'Edit highlight' }) : t('stories.highlightNewTitle', { defaultValue: 'New highlight' })}
          </DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-3">
          <Input value={title} onChange={e => setTitle(e.target.value)} maxLength={HIGHLIGHT_NAME_MAX}
            placeholder={t('stories.highlightName', { defaultValue: 'Name' })} aria-label={t('stories.highlightName', { defaultValue: 'Name' })}
            className="h-11 text-base text-white" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
            {items.map(item => (
              <Tile key={item.id} item={item} on={picked.includes(item.id)} onPress={() => toggle(item.id)}
                date={new Date(item.createdAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })} />
            ))}
            {archive.isLoading && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-[2/3] rounded-xl" />)}
          </div>
          {(archive.isError || archive.hasNextPage) && (
            <KitButton variant="quiet" className="mx-auto mt-3 block" disabled={archive.isFetching}
              onClick={() => void (archive.hasNextPage ? archive.fetchNextPage() : archive.refetch())}>
              {t(archive.isError ? 'common.retry' : 'common.loadMore')}
            </KitButton>
          )}
        </div>
        <div className="flex gap-2 border-t border-white/10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {highlight && (
            <KitButton variant="quiet" className="text-red-400" disabled={busy} onClick={() => void askRemove()}>
              {t('common.delete', { defaultValue: 'Delete' })}
            </KitButton>
          )}
          <KitButton variant="primary" className="flex-1" disabled={busy || !title.trim() || !picked.length} onClick={() => save.mutate()}>
            {highlight || !picked.length
              ? t('common.save', { defaultValue: 'Save' })
              : t('stories.highlightAdd', { count: picked.length, defaultValue_one: 'Highlight {{count}} story', defaultValue_other: 'Highlight {{count}} stories' })}
          </KitButton>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function Tile({ item, on, date, onPress }: { item: StoryItem; on: boolean; date: string; onPress: () => void }) {
  const { t } = useTranslation();
  const still = momentStill(item);
  // A story keeps the audience it was shared with: mark the ones not everyone will see.
  const limited = item.audience !== 'everyone';
  const audience = item.audience === 'close_friends' ? t('stories.closeFriends', { defaultValue: 'Close Friends' }) : t('stories.highlightLimited', { defaultValue: 'Not for everyone' });
  const Badge = item.audience === 'close_friends' ? Star : Users;
  return (
    <button type="button" aria-pressed={on} aria-label={limited ? `${date}, ${audience}` : date} onClick={onPress} data-keep-dark
      className="relative aspect-[2/3] overflow-hidden rounded-xl bg-zinc-900 transition-transform active:scale-[0.97]">
      {still
        ? <img src={still} alt="" loading="lazy" draggable={false} className={cn('absolute inset-0 size-full object-cover transition-opacity', on ? 'opacity-100' : 'opacity-80')} />
        : <Film aria-hidden size={22} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/70" />}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/70 to-transparent" />
      <span aria-hidden className="absolute bottom-2 left-2 text-[11px] font-semibold">{date}</span>
      {limited && <Badge aria-hidden size={13} className="absolute bottom-2 right-2" />}
      <span aria-hidden className={cn('absolute right-2 top-2 grid size-6 place-items-center rounded-full border-2 border-white', on ? 'bg-white text-black' : 'bg-black/30')}>
        {on && <Check size={14} strokeWidth={3} />}
      </span>
    </button>
  );
}
