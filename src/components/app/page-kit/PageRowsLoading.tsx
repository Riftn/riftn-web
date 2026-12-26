import { cn } from '@/lib/utils';

/** Rows on their way: a page's own list while it loads, the size of the rows it becomes. */
export function PageRowsLoading({ rows = 6, round, label, className }: { rows?: number; /** People: the picture is a circle. */ round?: boolean; label?: string; className?: string }) {
  return (
    <div
      data-page-loading
      {...(label ? { role: 'status', 'aria-label': label } : { 'aria-hidden': true })}
      className={cn('flex w-full flex-col gap-4', className)}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className={cn('theme-skeleton h-10 w-10 shrink-0', round ? 'rounded-full' : 'rounded-lg')} />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="theme-skeleton h-3 rounded" style={{ width: `${[56, 42, 64, 48][i % 4]}%` }} />
            <div className="theme-skeleton h-2.5 rounded" style={{ width: `${[34, 28, 38, 24][i % 4]}%` }} />
          </div>
          <div className="theme-skeleton h-3 w-12 shrink-0 rounded" />
        </div>
      ))}
    </div>
  );
}
