import type { ReactNode } from 'react';
import { Check, Loader2, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

export type SafetyTone = 'wait' | 'ok' | 'plain' | 'care' | 'stop';

const TONE: Record<SafetyTone, string> = {
  wait: 'text-zinc-400', ok: 'text-emerald-300', plain: 'text-zinc-400', care: 'text-amber-300', stop: 'text-red-400',
};

/** One fact about a link or a file, said once. */
export function SafetyLine({ tone, children }: { tone: SafetyTone; children: ReactNode }) {
  const Icon = tone === 'wait' ? Loader2 : tone === 'ok' ? Check : TriangleAlert;
  return (
    <p data-safety-line={tone} className="mt-3 flex items-start gap-2.5 text-[14px] leading-snug text-white">
      <Icon aria-hidden className={cn('mt-px h-4 w-4 shrink-0', TONE[tone], tone === 'wait' && 'animate-spin')} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export const KIT_BOX = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' } as const;
