import { lazy, Suspense, type ComponentProps } from 'react';

const Loader = lazy(() => import('./VideoGlitchLoader').then(m => ({ default: m.VideoGlitchLoader })));

// The player already owns the poster. A second fallback can crop it before the effect loads.
export function VideoGlitchLoader(props: ComponentProps<typeof Loader>) {
  return (
    <Suspense fallback={null}>
      <Loader {...props} />
    </Suspense>
  );
}
