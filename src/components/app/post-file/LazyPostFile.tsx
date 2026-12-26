import { Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { PostFile } from '@/lib/api/dehub/post-files';

const PostFileRow = lazyWithRetry(async () => ({ default: (await import('./PostFileRow')).PostFileRow }));

/** Lazy: cards are on the boot path and few posts carry a file. The seat is the row's own height, so nothing moves. */
export function LazyPostFile(props: { tokenId: string; file: PostFile; isOwnPost?: boolean }) {
  return (
    <div className="min-h-[64px]" data-no-navigate>
      <Suspense fallback={null}><PostFileRow {...props} /></Suspense>
    </div>
  );
}
