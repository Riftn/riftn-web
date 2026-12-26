import { Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { AD_SHAPES, type AdShapeId } from '@/lib/ads/ad-shapes';

const PhotoStudio = lazyWithRetry(() =>
  import('@/features/post/components/PhotoStudio').then(({ PhotoStudio }) => ({ default: PhotoStudio })),
);

/** The photo editor with the crop held to one of the ad shapes. */
export function AdCropDialog({ file, shape, onCancel, onApply }: {
  file: File; shape: AdShapeId; onCancel: () => void; onApply: (file: File) => void;
}) {
  return (
    <Suspense fallback={null}>
      <PhotoStudio
        photos={[{ original: file }]}
        startIndex={0}
        startTab="crop"
        lockRatio={AD_SHAPES.find(({ id }) => id === shape)!.ratio}
        onClose={onCancel}
        // No result: the picture already had this shape.
        onDone={(results) => onApply(results[0]?.file ?? file)}
      />
    </Suspense>
  );
}
