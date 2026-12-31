import { Skeleton } from '@/components/ui/skeleton';

/** The shape of a thread while its comments, or their code, arrive. */
export function CommentsLoading() {
  return (
    <div className="px-3 py-2 space-y-5" aria-busy="true" data-comments-skeleton>
      {[0.72, 0.5, 0.62].map((w, i) => (
        <div key={i} className="flex items-start gap-3">
          <Skeleton className="w-8 h-8 rounded-avatar bg-white/[0.06] shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <Skeleton className="h-3 w-24 rounded bg-white/[0.06]" />
            <Skeleton className="h-3 rounded bg-white/[0.06]" style={{ width: `${w * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
