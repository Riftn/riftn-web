import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * A profile's posts on their way in: the same three columns, tile shape and
 * gaps as ProfileMixedGrid, so nothing changes shape when they land. `toolbar`
 * also draws the view, order and search row while the page itself is loading.
 */
export function ProfileGridLoading({ rows = 3, toolbar = false }: { rows?: number; toolbar?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t('common.loading', 'Loading')} className={toolbar ? 'space-y-2 sm:space-y-3' : undefined}>
      {toolbar && (
        <div className="flex h-9 items-center gap-3 px-2">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="size-4 rounded" />
          <Skeleton className="h-3 w-24 rounded" />
          <Skeleton className="ml-auto size-4 rounded" />
          <Skeleton className="size-4 rounded" />
        </div>
      )}
      <div data-profile-grid-loading className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-xl">
        {Array.from({ length: rows * 3 }, (_, index) => (
          <Skeleton key={index} data-keep-square className="aspect-[3/4] rounded-[3px]" />
        ))}
      </div>
    </div>
  );
}
