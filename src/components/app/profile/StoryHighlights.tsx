import { lazy, Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Film, Loader2, Pencil, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { useMatureContent } from '@/hooks/use-mature-content';
import { getStoryArchive, momentStill } from '@/lib/api/dehub/stories';
import { getHighlights, openHighlight, type StoryHighlight } from '@/lib/api/dehub/story-highlights';
import { cn } from '@/lib/utils';
import { useStoriesStore } from '@/store/storiesStore';

const HighlightEditor = lazy(() => import('./HighlightEditor'));

/**
 * Story highlights: named circles on a profile, each holding stories picked
 * from the owner's archive. Visitors see the ones they may open; the owner
 * also gets a circle to add one and a pencil to change them.
 */
export function StoryHighlights({ profileAddress }: { profileAddress: string }) {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated } = useAuth();
  const address = profileAddress.toLowerCase();
  const own = isAuthenticated && walletAddress?.toLowerCase() === address;
  const { showMatureContent } = useMatureContent();
  const kidsMode = useKidsModeLock();
  const canSeeMature = showMatureContent && !kidsMode;
  const openViewer = useStoriesStore(s => s.openViewer);
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState<StoryHighlight | 'new' | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['story-highlights', address, isAuthenticated ? walletAddress?.toLowerCase() : 'guest', canSeeMature],
    queryFn: () => getHighlights(address, isAuthenticated),
    staleTime: 60_000,
    retry: false,
  });
  // Nothing to add from until there is a story in the archive.
  const archive = useQuery({
    queryKey: ['story-highlights-archive', address],
    queryFn: () => getStoryArchive(undefined, 1),
    enabled: own && data?.highlights.length === 0,
    staleTime: 60_000,
    retry: false,
  });
  const highlights = data?.highlights ?? [];
  const canAdd = own && !!data && (highlights.length > 0 || !!archive.data?.items.length);
  if (!highlights.length && !canAdd) return null;

  const play = async (highlight: StoryHighlight, from: DOMRect) => {
    if (opening) return;
    setOpening(highlight.id);
    try {
      const { author, items } = await openHighlight(highlight.id, isAuthenticated);
      openViewer([{ author, own, following: false, seen: true, latestAt: items[items.length - 1].createdAt, items }], 0, { item: 0, from });
    } catch {
      toast.error(t('stories.highlightOpenFailed', { defaultValue: "Couldn't open it. Try again." }));
    } finally {
      setOpening(null);
    }
  };

  return (
    <section data-story-highlights aria-label={t('stories.highlights', { defaultValue: 'Highlights' })} className="mt-3">
      <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:-mx-6 sm:px-6">
        {highlights.map(highlight => {
          const still = momentStill(highlight.cover);
          return (
            <Circle key={highlight.id} label={highlight.title} ring
              aria={editing ? t('stories.highlightEditNamed', { title: highlight.title, defaultValue: 'Edit {{title}}' }) : highlight.title}
              onPress={from => editing ? setSheet(highlight) : void play(highlight, from)}>
              {still ? <img src={still} alt="" draggable={false} loading="lazy" className="size-full object-cover" /> : <Film aria-hidden size={20} className="text-white" />}
              {(editing || opening === highlight.id) && (
                <span aria-hidden data-keep-dark className="absolute inset-0 grid place-items-center bg-black/50 text-white">
                  {editing ? <Pencil size={18} /> : <Loader2 size={20} className="animate-spin" />}
                </span>
              )}
            </Circle>
          );
        })}
        {canAdd && (
          <Circle label={t('stories.highlightNew', { defaultValue: 'New' })} aria={t('stories.highlightNewTitle', { defaultValue: 'New highlight' })} onPress={() => setSheet('new')}>
            <Plus aria-hidden size={22} className="text-white" />
          </Circle>
        )}
        {own && highlights.length > 0 && (
          <Circle label={editing ? t('common.done', { defaultValue: 'Done' }) : t('common.edit', { defaultValue: 'Edit' })} pressed={editing} onPress={() => setEditing(!editing)}>
            <Pencil aria-hidden size={18} className="text-white" />
          </Circle>
        )}
      </ul>
      {sheet && (
        <Suspense fallback={null}>
          <HighlightEditor address={address} highlight={sheet === 'new' ? null : sheet} canSeeMature={canSeeMature}
            onClose={() => { setSheet(null); setEditing(false); }} />
        </Suspense>
      )}
    </section>
  );
}

function Circle({ label, aria, ring, pressed, onPress, children }: {
  label: string;
  aria?: string;
  ring?: boolean;
  pressed?: boolean;
  onPress: (from: DOMRect) => void;
  children: React.ReactNode;
}) {
  return (
    <li className="w-16 shrink-0">
      <button type="button" aria-label={aria ?? label} aria-pressed={pressed} onClick={e => onPress(e.currentTarget.firstElementChild!.getBoundingClientRect())}
        className="flex w-full flex-col items-center gap-1.5 transition-transform active:scale-[0.97]">
        <span aria-hidden className={cn('grid size-16 place-items-center rounded-full p-[2px]', !ring && 'border border-white/20')}
          style={ring ? { background: 'var(--tint-accent, rgba(255,255,255,.7))' } : undefined}>
          <span data-keep-dark={ring || undefined}
            className={cn('relative grid size-full place-items-center overflow-hidden rounded-full', ring && 'border-2 border-[hsl(var(--background))] bg-zinc-800')}>
            {children}
          </span>
        </span>
        <span className="w-full truncate text-center text-xs text-white">{label}</span>
      </button>
    </li>
  );
}
