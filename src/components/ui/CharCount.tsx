import { cn } from '@/lib/utils';

/** Letters used, shown only once the limit is close. Holds its space so nothing moves. */
export function CharCount({ length, max, className }: { length: number; max: number; className?: string }) {
  return (
    <span className={cn('tabular-nums', length < max * 0.8 && 'invisible', className)}>
      {length}/{max}
    </span>
  );
}
