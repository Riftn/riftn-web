import { cn } from '@/lib/utils';

export function PostCharCounter({ count, max }: { count: number; max: number }) {
  return (
    <span className={cn("shrink-0 text-xs", count >= max ? "text-amber-400" : "text-white/60", count < max * 0.8 && "invisible")}>
      {/* exact-number: the writer needs the exact character limit */}
      {count.toLocaleString('en-US')}/{max.toLocaleString('en-US')}
    </span>
  );
}
