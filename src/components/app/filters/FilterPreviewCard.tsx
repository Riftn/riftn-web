import { lookCss, type MadeFilter } from '@/lib/made-filters';
import { FilterOverlay } from '@/components/app/stories/MomentFilters';
import { cn } from '@/lib/utils';

/** The picture every filter is shown on, so filters compare side by side. */
export const FILTER_SAMPLE_PHOTO = '/login-stack/1094937728185883349.jpg';

/** A filter drawn on the sample picture, 9:16 like a Moment. */
export function FilterPreviewCard({ filter, className }: { filter: Pick<MadeFilter, 'look' | 'tint' | 'vignette' | 'frameUrl' | 'name'>; className?: string }) {
  return (
    <div className={cn('relative aspect-[9/16] overflow-hidden rounded-[12px] bg-black', className)} data-on-media>
      <img src={FILTER_SAMPLE_PHOTO} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ filter: lookCss(filter.look) }} draggable={false} />
      <FilterOverlay filter={filter} />
    </div>
  );
}
