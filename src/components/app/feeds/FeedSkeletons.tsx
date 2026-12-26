/**
 * Feed Skeleton Components
 * ========================
 * Shimmering skeleton loaders matching the liquid glass bento card UI.
 * Avatars are rounded-md, action buttons are rounded-xl, cards use border-white/[0.08].
 * Collapse-aware: skeletons match multi-column layouts in fullscreen mode.
 * 
 * @module components/app/feeds/FeedSkeletons
 */

import { cn } from '@/lib/utils';
import { FeedCardSkeleton, ImmersiveGridSkeleton } from '@/components/app/cards/FeedCardSkeleton';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { useSidebarCollapse } from '@/contexts/SidebarCollapseContext';
import { useCinematicPhone } from '@/hooks/use-cinematic-phone';

// ============================================================================
// BASE SKELETON
// ============================================================================

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div {...props}
      className={cn(
        "home-skeleton-block rounded-lg",
        className
      )} 
    />
  );
}

// ============================================================================
// VIDEO CARD SKELETON
// ============================================================================

export function VideoCardSkeleton() {
  return <FeedCardSkeleton variant="video" />;
}

// ============================================================================
// MUSIC VIDEO SKELETON
// ============================================================================

export function MusicVideoCardSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="w-full aspect-video rounded-xl" />
      <div className="flex items-center gap-2">
        <Skeleton className="w-8 h-8 rounded-avatar flex-shrink-0" />
        <div className="flex-1 space-y-1">
          <Skeleton className="h-3 w-3/4 rounded" />
          <Skeleton className="h-2 w-1/2 rounded" />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// LIVE STREAM SKELETON
// ============================================================================

export function LiveStreamCardSkeleton() {
  return (
    <div data-live-card-tile className="h-[350px] rounded-xl border border-white/[0.12] bg-white/[0.03] p-3 flex-shrink-0 w-72 sm:w-80">
      {/* Header */}
      <div className="flex items-center gap-3 pb-3">
        <Skeleton className="w-9 h-9 rounded-avatar flex-shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-3/4 rounded" />
          <Skeleton className="h-3 w-1/2 rounded" />
        </div>
      </div>
      {/* Thumbnail */}
      <Skeleton className="w-full aspect-video rounded-lg" />
      {/* Actions */}
      <div className="pt-3 space-y-2">
        <Skeleton className="h-4 w-full rounded" />
        <Skeleton className="h-3 w-2/3 rounded" />
      </div>
    </div>
  );
}

// ============================================================================
// IMAGE COLLAGE SKELETON
// ============================================================================

export function ImageCollageSkeleton({ cols = 3 }: { cols?: number }) {
  const count = cols * 4;
  return (
    <div 
      className={cn(
        "grid gap-0.5 sm:gap-1 overflow-hidden rounded-t-2xl",
        cols === 4 ? "grid-cols-4" : "grid-cols-3"
      )}
      style={{ gridAutoFlow: 'dense' }}
    >
      {Array.from({ length: count }).map((_, i) => {
        const isLarge = i % 4 === 0;
        return (
          <Skeleton 
            key={i} 
            /* The collage it stands in for is edge-to-edge; a rounded
               placeholder makes the grid visibly change shape on load. */
            data-keep-square
            className={cn(
              "aspect-square rounded-none",
              isLarge && "col-span-2 row-span-2"
            )} 
          />
        );
      })}
    </div>
  );
}

// ============================================================================
// COMPOSITE SKELETONS - Full feed loading states (collapse-aware)
// ============================================================================

/**
 * Videos feed skeleton - matches 2-column grid in collapsed mode
 */
export function VideosFeedSkeleton() {
  const { isCollapsed } = useSidebarCollapse();
  if (useImmersiveDesktop()?.mode === 'list') return <ImmersiveGridSkeleton />;

  return (
    <div className="space-y-3">
      <div className={cn("space-y-3", isCollapsed && "sm:grid sm:grid-cols-2 sm:gap-4 sm:space-y-0")}>
        {Array.from({ length: isCollapsed ? 6 : 3 }).map((_, i) => (
          <VideoCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

/**
 * Images feed skeleton - matches 4-col collage in collapsed mode
 */
export function ImagesFeedSkeleton() {
  const { isCollapsed } = useSidebarCollapse();

  return (
    <div className="space-y-3">
      <ImageCollageSkeleton cols={isCollapsed ? 4 : 3} />
    </div>
  );
}

/**
 * Shorts feed skeleton - wider grid in collapsed mode
 */
export function ShortsFeedSkeleton() {
  const { isCollapsed } = useSidebarCollapse();

  return (
    <div className="space-y-3">
      {/* Same columns as the loaded grid (ShortsFeed gridCols): two, three on wide screens with the sidebar collapsed. */}
      <div className={cn("grid grid-cols-2 gap-2 sm:gap-3", isCollapsed && "lg:grid-cols-3")}>
        {Array.from({ length: isCollapsed ? 6 : 4 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[9/16] rounded-xl" />
        ))}
      </div>
    </div>
  );
}

/** One chart: title, search, its orders, then the numbered rows (ChartDesk). */
function MusicChartSkeleton({ thumbs = false }: { thumbs?: boolean }) {
  return (
    <div data-listening-desk>
      <Skeleton className="mb-3 h-7 w-40 rounded" />
      <div className="-mt-1 mb-3.5 flex h-[38px] items-center gap-5">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-3.5 w-20 rounded" />)}
      </div>
      <div className="h-[420px] overflow-hidden">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex min-h-[56px] items-center gap-3 px-2.5 py-2.5">
            <Skeleton className="h-3 w-5 rounded" />
            {thumbs && <Skeleton className="h-9 w-16 flex-shrink-0 rounded-lg" />}
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3 w-3/4 rounded" />
              <Skeleton className="h-2.5 w-1/3 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Music feed skeleton - the page opens on its charts, one under the other
 */
export function MusicFeedSkeleton() {
  return (
    <div data-music-sections className="space-y-10">
      <MusicChartSkeleton />
      <MusicChartSkeleton thumbs />
    </div>
  );
}

/**
 * Live feed skeleton
 */
export function LiveFeedSkeleton() {
  return (
    <div className="space-y-4">
      {/* Streams skeleton */}
      <div data-scene-pane data-live-row className="space-y-3">
        <Skeleton className="h-5 w-20 rounded ml-1" />
        <div className="flex gap-3 overflow-hidden pr-12">
          <LiveStreamCardSkeleton />
          <LiveStreamCardSkeleton />
          <LiveStreamCardSkeleton />
        </div>
      </div>
      {/* Stages row, between the streams and the categories */}
      <div data-scene-pane data-live-row className="space-y-3">
        <Skeleton className="h-6 w-24 rounded" />
        <div className="flex gap-3 overflow-hidden">
          {[0, 1].map((i) => <Skeleton key={i} className="h-[322px] w-[260px] flex-shrink-0 rounded-xl" />)}
        </div>
      </div>
      {/* Categories skeleton */}
      <div data-scene-pane data-live-row className="space-y-3">
        <Skeleton className="h-5 w-24 rounded ml-1" />
        <div className="flex gap-3 overflow-hidden pr-12">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex-shrink-0">
              <Skeleton className="w-24 sm:w-28 aspect-[3/4] rounded-xl" />
              <Skeleton className="h-3 w-20 rounded mt-1.5" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The Live tab on System phones: game covers, then two streams across. */
function CinematicLiveSkeleton() {
  return (
    <div className="px-2 pt-[calc(env(safe-area-inset-top,0px)+3.75rem)]">
      <div className="-mx-2 mt-4 flex gap-2.5 overflow-hidden px-3.5 py-1">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] w-[92px] flex-shrink-0 rounded-[10px]" />)}
      </div>
      <Skeleton className="mx-1.5 mb-2.5 mt-5 h-7 w-32 rounded" />
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3.5 px-1.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i}>
            <Skeleton className="aspect-video rounded-[10px]" />
            <Skeleton className="mt-1.5 h-3 w-3/4 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * What a Home tab shows while its code loads: the same placeholder, in the
 * same box, as the feed itself shows next. One shape from tap to content.
 */
export function TabFeedSkeleton({ tab }: { tab: 'videos' | 'images' | 'shorts' | 'live' | 'music' }) {
  const cinematicPhone = useCinematicPhone();
  switch (tab) {
    case 'shorts':
      return <div data-grid-feed className="px-2 pb-2 sm:px-3 sm:pb-3"><ShortsFeedSkeleton /></div>;
    case 'music':
      return <div className="px-2 sm:px-3"><MusicFeedSkeleton /></div>;
    case 'live':
      if (cinematicPhone) return <CinematicLiveSkeleton />;
      return <div className="p-2 pt-0 sm:p-3 sm:pt-0"><LiveFeedSkeleton /></div>;
    default:
      return <div className="p-2 pt-0 sm:p-3 sm:pt-0">{tab === 'images' ? <ImagesFeedSkeleton /> : <VideosFeedSkeleton />}</div>;
  }
}
