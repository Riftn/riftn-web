import { Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

const PhotoStudio = lazyWithRetry(() =>
  import('@/features/post/components/PhotoStudio').then(({ PhotoStudio }) => ({ default: PhotoStudio })),
);

/** Width over height of a profile banner. */
const BANNER_RATIO = 3;

/** The post and request photo editor, with the crop held to the banner's shape. */
export function BannerCropDialog({ file, onCancel, onApply }: {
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
        lockRatio={BANNER_RATIO}
        onClose={onCancel}
        // No result: the picture already had the banner's shape.
        onDone={(results) => { void onApply(results[0]?.file ?? file); }}
      />
    </Suspense>
  );
}
