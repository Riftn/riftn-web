import { Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { ProfileImageKind } from '@/lib/profile-image-edit';

const PhotoStudio = lazyWithRetry(() =>
  import('@/features/post/components/PhotoStudio').then(({ PhotoStudio }) => ({ default: PhotoStudio })),
);

/** Width over height of each picture. */
const RATIO: Record<ProfileImageKind, number> = { avatar: 1, cover: 3 };

/** The post and request photo editor, with the crop held to the picture's shape. */
export function ProfileCropDialog({ kind, file, onCancel, onApply }: {
  kind: ProfileImageKind;
  file: File;
  onCancel: () => void;
  onApply: (file: File) => void | Promise<void>;
}) {
  return (
    <Suspense fallback={null}>
      <PhotoStudio
        photos={[{ original: file }]}
        startIndex={0}
        startTab="crop"
        lockRatio={RATIO[kind]}
        onClose={onCancel}
        // No result: the picture already had this shape.
        onDone={(results) => { void onApply(results[0]?.file ?? file); }}
      />
    </Suspense>
  );
}
