import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import Pencil from '@/components/ui/cut-icons/edit';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { StudioEdits } from '@/features/post/lib/studioPaint';
import type { StudioResult } from '@/features/post/components/PhotoStudio';

const PhotoStudio = lazyWithRetry(() =>
  import('@/features/post/components/PhotoStudio').then(({ PhotoStudio }) => ({ default: PhotoStudio })),
);

/** A photo picked for a comment, with what the editor needs to reopen it as it was left. */
export interface CommentPhotoSource {
  /** The picture before any edit. */
  original: File;
  edits?: StudioEdits | null;
}

export interface CommentPhotoEdit {
  file: File;
  original: File;
  edits: StudioEdits;
}

/**
 * The photo editor from messages (crop, rotate, looks, text, drawing), opened
 * on a photo attached to a comment before it is sent.
 */
export function CommentPhotoEditor({
  source,
  onClose,
  onDone,
}: {
  source: CommentPhotoSource;
  onClose: () => void;
  onDone: (edit: CommentPhotoEdit) => void;
}) {
  return (
    <Suspense fallback={null}>
      <PhotoStudio
        photos={[{ original: source.original, edits: source.edits }]}
        startIndex={0}
        startTab="crop"
        onClose={onClose}
        onDone={(results: StudioResult[]) => {
          const r = results[0];
          if (r) onDone({ file: r.file, original: r.original, edits: r.edits });
          else onClose();
        }}
      />
    </Suspense>
  );
}

/** Small pencil on the thumbnail, so people know a tap opens the editor. */
export function EditPhotoBadge() {
  return (
    <span
      aria-hidden
      data-keep-dark
      className="pointer-events-none absolute bottom-1 left-1 flex h-6 w-6 items-center justify-center rounded-lg bg-black/60 text-white"
    >
      <Pencil className="h-3.5 w-3.5" />
    </span>
  );
}

export function useEditPhotoLabel() {
  const { t } = useTranslation();
  return t('comments.editPhoto', 'Edit photo');
}
