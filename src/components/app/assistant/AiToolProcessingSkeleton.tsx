import '@/styles/skeleton.css';
/**
 * Holds the place of a song or sound while a tool makes it: what it is doing,
 * then the shape of the player that comes. The tools report no progress, so
 * none is shown.
 */

import { MarkdownText } from '@/lib/markdown';

export function AiToolProcessingSkeleton({ content }: { content: string }) {
  return (
    <div className="max-w-[85%] flex flex-col gap-2">
      <div className="bg-[var(--skeleton-surface)] text-[var(--skeleton-ink)] rounded-2xl px-4 py-2.5">
        <MarkdownText content={content} className="text-sm" />
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-[var(--skeleton-surface)] p-4" aria-hidden="true">
        <div className="h-10 w-10 shrink-0 rounded-full theme-skeleton shimmer-skeleton" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-3/4 rounded-full theme-skeleton shimmer-skeleton" />
          <div className="h-2.5 w-1/2 rounded-full theme-skeleton shimmer-skeleton" />
        </div>
      </div>
    </div>
  );
}
