import { cn } from '@/lib/utils';

export function PostCharCounter({ count, max }: { count: number; max: number }) {
  // exact-number: the writer needs the exact character limit
  const limit = max.toLocaleString('en-US');
  const written = count.toLocaleString('en-US'); // exact-number
  // The widest count holds the seat, so what sits beside it stays still while
  // someone writes.
  return (
    <span className={cn("grid shrink-0 justify-items-end text-xs tabular-nums", count >= max ? "text-amber-400" : "text-white/60", count < max * 0.8 && "invisible")}>
      <span aria-hidden className="invisible col-start-1 row-start-1">{limit}/{limit}</span>
      <span className="col-start-1 row-start-1">{written}/{limit}</span>
    </span>
  );
}
