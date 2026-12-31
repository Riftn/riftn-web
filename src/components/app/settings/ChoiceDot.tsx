import { cn } from '@/lib/utils';

/** The round mark of a one-of-many list: filled with a hole when picked. */
export function ChoiceDot({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={cn(
      'grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
      on ? 'border-white bg-white' : 'border-zinc-500',
    )}>
      {on && <span className="size-1.5 rounded-full bg-black" />}
    </span>
  );
}
