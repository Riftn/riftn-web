import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';

/** The search bar and the games, on their way. */
export function ArcadeListLoading() {
  return (
    <div className="space-y-6">
      <div aria-hidden className="theme-skeleton h-11 w-full rounded-xl" />
      <PageTilesLoading tiles={6} onPage tile="aspect-video rounded-lg" className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3" />
    </div>
  );
}
