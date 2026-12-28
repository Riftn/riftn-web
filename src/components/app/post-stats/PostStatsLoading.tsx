import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';

/**
 * The post's numbers on their way, also while their code is. They fill more
 * than a screen, so this does too: the sections under them used to stand at
 * the top for a moment and were then pushed out of sight.
 */
export function PostStatsLoading() {
  return <PageTilesLoading tiles={18} className="grid grid-cols-2 gap-2" tile="h-20 rounded-xl" />;
}
