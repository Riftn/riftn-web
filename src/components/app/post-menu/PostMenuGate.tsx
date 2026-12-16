import { lazy, Suspense, useEffect, useState } from 'react';
import { usePostMenuState, useWhySeeingState } from '@/lib/post-menu';

const PostMenuHost = lazy(() => import('./PostMenuHost'));
const WhySeeingHost = lazy(() => import('./WhySeeingSheet'));

/**
 * Loads the post right-click menu on the first right-click and keeps it
 * mounted after, so the sheets it opens outlive the menu.
 */
export function PostMenuGate() {
  const open = usePostMenuState();
  const why = useWhySeeingState();
  const [loaded, setLoaded] = useState(false);
  const [whyLoaded, setWhyLoaded] = useState(false);
  useEffect(() => { if (open) setLoaded(true); }, [open]);
  useEffect(() => { if (why) setWhyLoaded(true); }, [why]);
  return (
    <>
      {(loaded || open) && (
        <Suspense fallback={null}>
          <PostMenuHost />
        </Suspense>
      )}
      {(whyLoaded || why) && (
        <Suspense fallback={null}>
          <WhySeeingHost />
        </Suspense>
      )}
    </>
  );
}
