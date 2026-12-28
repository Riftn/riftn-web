import { useEffect, useState, type ComponentProps } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { loadOnUse } from '../lib/load-on-use';
import type { GoLiveModal as GoLiveModalPart } from '@/components/app/modals/GoLiveModal';
import type { DehubLinkEmbed as DehubLinkEmbedPart } from '@/components/app/cards/DehubLinkEmbed';
import type { ArticleComposer as ArticleComposerPart } from './ArticleComposer';
import type { CameraCaptureModal as CameraCaptureModalPart } from './CameraCaptureModal';
import type { ComicPagesEditor as ComicPagesEditorPart } from './ComicPagesEditor';
import type { MultiPostSheet as MultiPostSheetPart } from './MultiPostSheet';
import type { PostMediaPreview as PostMediaPreviewPart } from './PostMediaPreview';
import type { ScheduleSheet as ScheduleSheetPart } from './ScheduleSheet';
import type { SoundPicker as SoundPickerPart } from './SoundPicker';
import type { MediaWork as MediaWorkPart } from '../page/MediaWork';

/*
 * The parts of the composer that most posts never touch. Together they weigh
 * more than the rest of it, and the first tap on + used to wait for them all.
 * They come one by one while the open composer is idle, or at once when used.
 */

const isOpen = (props: { isOpen: boolean }) => props.isOpen;

type MediaPreviewProps = ComponentProps<typeof PostMediaPreviewPart>;
const MediaPreview = loadOnUse<MediaPreviewProps>(
  () => import('./PostMediaPreview').then((m) => m.PostMediaPreview),
  {
    used: (props) => props.media.length > 0,
    waiting: <Skeleton className="mt-2 h-[160px] w-[120px] rounded-2xl sm:h-[200px] sm:w-[150px] md:h-[240px] md:w-[180px]" />,
  },
);
/** The attached photos, videos and songs with their editors. */
export function PostMediaPreview(props: MediaPreviewProps) {
  // A file added after this opens its editor by itself; what was there already does not.
  const [there] = useState(() => new Set(props.media.map((m) => m.preview)));
  return <MediaPreview {...props} attachedBefore={there} />;
}

export const MediaWork = loadOnUse<ComponentProps<typeof MediaWorkPart>>(
  () => import('../page/MediaWork').then((m) => m.MediaWork),
);

export const SoundPicker = loadOnUse<ComponentProps<typeof SoundPickerPart>>(
  () => import('./SoundPicker').then((m) => m.SoundPicker),
  { used: isOpen, closed: { isOpen: false } },
);

export const ScheduleSheet = loadOnUse<ComponentProps<typeof ScheduleSheetPart>>(
  () => import('./ScheduleSheet').then((m) => m.ScheduleSheet),
  { used: isOpen, closed: { isOpen: false } },
);

export const CameraCaptureModal = loadOnUse<ComponentProps<typeof CameraCaptureModalPart>>(
  () => import('./CameraCaptureModal').then((m) => m.CameraCaptureModal),
  { used: isOpen },
);

export const MultiPostSheet = loadOnUse<ComponentProps<typeof MultiPostSheetPart>>(
  () => import('./MultiPostSheet').then((m) => m.MultiPostSheet),
  { used: (props) => props.open, closed: { open: false } },
);

export const GoLiveModal = loadOnUse<ComponentProps<typeof GoLiveModalPart>>(
  () => import('@/components/app/modals/GoLiveModal').then((m) => m.GoLiveModal),
  { used: isOpen, closed: { isOpen: false } },
);

export const DehubLinkEmbed = loadOnUse<ComponentProps<typeof DehubLinkEmbedPart>>(
  () => import('@/components/app/cards/DehubLinkEmbed').then((m) => m.DehubLinkEmbed),
  { waiting: <Skeleton className="h-24 w-full rounded-2xl" /> },
);

export const ArticleComposer = loadOnUse<ComponentProps<typeof ArticleComposerPart>>(
  () => import('./ArticleComposer').then((m) => m.ArticleComposer),
  {
    waiting: (
      <div className="flex-1 space-y-4 px-4 pt-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    ),
  },
);

export const ComicPagesEditor = loadOnUse<ComponentProps<typeof ComicPagesEditorPart>>(
  () => import('./ComicPagesEditor').then((m) => m.ComicPagesEditor),
  { waiting: <Skeleton className="mt-3 h-[156px] w-full rounded-2xl" /> },
);

/** Most used first. Going live has its own warm-up (preloadGoLive). */
const PARTS = [MediaPreview, SoundPicker, ScheduleSheet, CameraCaptureModal, ArticleComposer, DehubLinkEmbed, MultiPostSheet, ComicPagesEditor];
const WARM_AFTER_MS = 600;

/** Fetches the parts above while an open composer has nothing else to do, one at a time so typing stays smooth. */
export function useWarmParts(open: boolean, asPage: boolean) {
  useEffect(() => {
    if (!open || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const parts = asPage ? [MediaPreview, MediaWork, ...PARTS.slice(1)] : PARTS;
    let closed = false;
    let idle = 0;
    let timer = window.setTimeout(() => next(0), WARM_AFTER_MS);
    const next = (at: number) => {
      const part = parts[at];
      if (closed || !part) return;
      const go = () => { void part.preload().then(() => next(at + 1), () => {}); };
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(go, { timeout: 2000 });
      else timer = window.setTimeout(go, 100);
    };
    return () => {
      closed = true;
      window.clearTimeout(timer);
      window.cancelIdleCallback?.(idle);
    };
  }, [open, asPage]);
}
