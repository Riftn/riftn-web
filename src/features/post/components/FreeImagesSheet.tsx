import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import Search from '@/components/ui/cut-icons/search';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { downloadFreeAsset, searchFreeAssets, searchFreeCoverPhotos, type FreeAsset } from '@/lib/editor/freeAssets';
import { cn } from '@/lib/utils';
import { LoadFailed } from '@/components/app/LoadFailed';

interface FreeImagesSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Starting search, usually the first words of the caption. */
  initialQuery?: string;
  /** Article covers: JPEG/PNG/WebP only; the credit comes back as a markdown line for the body. */
  forArticleCover?: boolean;
  /** The picked photo, ready to join the post, plus its credit line. */
  onPick: (file: File, credit: string | null) => void;
}

/**
 * Free photo search for the post composer: the same Openverse, Wikimedia,
 * Pexels and Pixabay library the blog editor uses, so a picture can sit next
 * to a post without being in the phone's gallery first.
 */
export function FreeImagesSheet({ open, onOpenChange, initialQuery, forArticleCover = false, onPick }: FreeImagesSheetProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [items, setItems] = useState<FreeAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [picking, setPicking] = useState<string | null>(null);
  const download = useRef<AbortController | null>(null);

  useEffect(() => () => download.current?.abort(), []);

  useEffect(() => {
    if (!open) return;
    const start = (initialQuery || '').replace(/https?:\/\/\S+/g, '').replace(/[#@]\S+/g, '').trim().split(/\s+/).slice(0, 4).join(' ');
    setQuery(start);
    setSubmitted(start || 'nature');
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open || !submitted) return;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    const results = forArticleCover
      ? searchFreeCoverPhotos(submitted, controller.signal, true)
      : searchFreeAssets({ kind: 'photo', query: submitted, signal: controller.signal }).then(result => result.items);
    results
      .then((photos) => { if (!controller.signal.aborted) setItems(photos); })
      .catch(() => { if (!controller.signal.aborted) { setItems([]); setFailed(true); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, submitted, forArticleCover, attempt]);

  const pick = async (asset: FreeAsset) => {
    if (download.current) return;
    const controller = new AbortController();
    download.current = controller;
    setPicking(asset.id);
    try {
      const file = await downloadFreeAsset(asset, controller.signal);
      if (controller.signal.aborted) return;
      if (forArticleCover && !/^image\/(?:jpeg|png|webp)$/.test(file.type)) throw new Error('Unsupported cover image type');
      const credit = !asset.attributionRequired || !asset.creator ? null
        : forArticleCover
          ? `_${t('freeImages.coverCredit', {
            creator: asset.creator.replace(/[[\]_*]/g, ''),
            license: asset.license,
            source: `[${asset.source}](${asset.landingUrl})`,
            interpolation: { escapeValue: false },
          })}_`
          : t('freeImages.credit', { defaultValue: 'Photo: {{creator}} ({{license}})', creator: asset.creator, license: asset.license });
      onPick(file, credit);
      onOpenChange(false);
    } catch {
      if (!controller.signal.aborted) toast.error(t('freeImages.failed', { defaultValue: "Couldn't add that photo. Try another one." }));
    } finally {
      download.current = null;
      if (!controller.signal.aborted) setPicking(null);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="max-h-[85dvh] text-white">
        <DrawerHeader className="shrink-0 border-b border-white/10">
          <DrawerTitle className="text-start">{t('freeImages.title', { defaultValue: 'Free images' })}</DrawerTitle>
        </DrawerHeader>
        <form
          className="shrink-0 space-y-2 px-4 pt-3"
          onSubmit={(e) => { e.preventDefault(); if (query.trim()) setSubmitted(query.trim()); }}
        >
          <div className="relative rounded-xl">
            <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70" />
            <Input
              data-search-surface
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('freeImages.search', { defaultValue: 'Search free photos' })}
              aria-label={t('freeImages.search', { defaultValue: 'Search free photos' })}
              enterKeyHint="search"
              className="h-11 rounded-xl border-0 bg-transparent pl-9 text-white placeholder:text-white/60 rtl:pl-3 rtl:pr-9"
            />
          </div>
          <DrawerDescription className="ps-9 text-[13px] leading-[18px]">
            {forArticleCover
              ? t('freeImages.coverNote')
              : t('freeImages.note', { defaultValue: 'Free to use photos. A credit is added when the owner asks for one.' })}
          </DrawerDescription>
        </form>
        <div className="min-h-[12rem] overflow-y-auto p-4">
          {loading ? (
            <PageTilesLoading tiles={12} className="grid grid-cols-3 gap-2 sm:grid-cols-4" />
          ) : failed ? (
            <LoadFailed onRetry={() => setAttempt((n) => n + 1)} size="section" />
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t('freeImages.empty', { defaultValue: 'No photos found. Try another word.' })}</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {items.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => pick(asset)}
                  disabled={!!picking}
                  aria-label={asset.title}
                  className={cn('relative aspect-square overflow-hidden rounded-xl bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current focus-visible:ring-offset-2 focus-visible:ring-offset-transparent', picking && picking !== asset.id && 'opacity-50')}
                >
                  <img src={asset.thumbnailUrl} alt={asset.title} loading="lazy" className="h-full w-full object-cover" />
                  {picking === asset.id && (
                    <span data-keep-dark="" className="absolute inset-0 flex items-center justify-center bg-black/50"><Loader2 className="h-5 w-5 animate-spin text-white" /></span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export default FreeImagesSheet;
