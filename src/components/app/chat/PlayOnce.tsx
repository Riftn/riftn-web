import { cn } from '@/lib/utils';
import { seenOnceLabel } from '@/lib/dm-destruct';

/** The dashed circle with a 1: this note plays once. */
export function PlayOnceMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={cn('h-5 w-5 shrink-0', className)} aria-hidden data-play-once-mark>
      <circle cx="12" cy="12" r="9.6" strokeDasharray="4.4 3.14" />
      <path d="M10.3 9.4 12.4 8v8" />
    </svg>
  );
}

/** What a played note leaves behind, for both people: "Voice note · Opened". */
export function OpenedNoteLine({ kind }: { kind: 'voice' | 'note' }) {
  return (
    <span className="flex items-center gap-2 py-0.5 text-sm font-medium" data-note-opened={kind}>
      <PlayOnceMark />
      {seenOnceLabel(kind, true)}
    </span>
  );
}
