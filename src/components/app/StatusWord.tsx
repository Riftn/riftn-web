import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'plain' | 'wait' | 'bad';

const INK: Record<StatusTone, string> = {
  plain: 'text-white/60',
  wait: 'text-amber-300',
  bad: 'text-red-300',
};

/** The state of an order, a job, an ad. A plain word: only one that needs care has a colour, and none has a box. */
export function StatusWord({ tone = 'plain', className, children }: { tone?: StatusTone; className?: string; children: ReactNode }) {
  return (
    <span data-status={tone} className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium', INK[tone], className)}>
      {children}
    </span>
  );
}
