import { cn } from '@/lib/utils';

const said = (label?: string) => (label ? { role: 'status', 'aria-label': label } : { 'aria-hidden': true as const });

/** Rows on their way: a page's own list while it loads, the size of the rows it becomes. */
export function PageRowsLoading({ rows = 6, round, bare, oneLine, noTail, picture = 'h-10 w-10', label, className, rowClassName }: {
  rows?: number;
  /** People: the picture is a circle. */
  round?: boolean;
  /** Rows without a picture. */
  bare?: boolean;
  /** Rows of one line of words. */
  oneLine?: boolean;
  /** Rows with nothing at their end. */
  noTail?: boolean;
  /** The size of the picture. */
  picture?: string;
  label?: string;
  className?: string;
  rowClassName?: string;
}) {
  return (
    <div data-page-loading {...said(label)} className={cn('flex w-full flex-col gap-4', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={cn('flex items-center gap-3', rowClassName)}>
          {bare ? null : <div className={cn('theme-skeleton shrink-0', picture, round ? 'rounded-full' : 'rounded-lg')} />}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="theme-skeleton h-3 rounded" style={{ width: `${[56, 42, 64, 48][i % 4]}%` }} />
            {oneLine ? null : <div className="theme-skeleton h-2.5 rounded" style={{ width: `${[34, 28, 38, 24][i % 4]}%` }} />}
          </div>
          {noTail ? null : <div className="theme-skeleton h-3 w-12 shrink-0 rounded" />}
        </div>
      ))}
    </div>
  );
}

/** Tiles on their way. `className` is the grid they will sit in, `tile` their shape. */
export function PageTilesLoading({ tiles = 4, tile = 'aspect-square rounded-xl', onPage, label, className }: {
  tiles?: number;
  tile?: string;
  /** Straight on the page, with no section round them: each gets the theme's pane, or it is lost on the scenery. */
  onPage?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <div data-page-loading {...said(label)} className={className}>
      {Array.from({ length: tiles }, (_, i) => (onPage
        ? <div key={i} data-page-bento className="overflow-hidden rounded-xl bg-zinc-900"><div className={cn('theme-skeleton', tile)} /></div>
        : <div key={i} className={cn('theme-skeleton', tile)} />))}
    </div>
  );
}
