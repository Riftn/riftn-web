import { cn } from '@/lib/utils';

/** A game on its way: the place of its board, then the place of what sits under it. */
export function GameLoading({ board = 'h-[380px]', side }: { /** Size of the board. */ board?: string; /** The list stands beside the board on a computer. */ side?: boolean }) {
  return (
    <div data-page-loading aria-hidden="true" className={cn('flex w-full flex-col gap-4', side && 'md:flex-row md:items-start')}>
      <div data-page-bento className={cn('w-full overflow-hidden rounded-2xl bg-zinc-900', side && 'md:max-w-[560px]', board)}>
        <div className="theme-skeleton h-full w-full rounded-2xl" />
      </div>
      <div data-page-bento className="flex min-w-0 flex-1 flex-col gap-4 rounded-2xl bg-zinc-900 p-4">
        <div className="theme-skeleton h-3.5 w-28 rounded" />
        {[64, 48, 56, 40].map((width) => (
          <div key={width} className="flex items-center gap-3">
            <div className="theme-skeleton h-7 w-7 shrink-0 rounded-full" />
            <div className="theme-skeleton h-3 rounded" style={{ width: `${width}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
