/**
 * Clean list kit (phones)
 * =======================
 * The pieces Explore's clean list is made of, for other phone pages to share
 * the look: word tabs with an underline, titled sections on one gutter split
 * by a hairline, and plain rows (lead, two lines, trail). No boxes.
 *
 * Phones only (useCleanPhone). Desktop never changes.
 *
 * @module components/app/clean/CleanKit
 */
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { usePhonePill } from '@/components/app/page-kit/PageKit';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';

import { formatCount } from '@/lib/format-count';

/** True on phones, where pages draw their clean list. */
export function useCleanPhone(): boolean {
  return usePhonePill();
}

export interface CleanWord<T extends string> {
  id: T;
  label: ReactNode;
  count?: number;
}

/** Word tabs under the pill: lit word bold with an underline that slides. */
export function CleanWords<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  size = 'md',
  className,
}: {
  items: CleanWord<T>[];
  value: T;
  onChange: (id: T) => void;
  layoutId: string;
  /** sm: a quieter second row (periods, sorts). */
  size?: 'md' | 'sm';
  className?: string;
}) {
  return (
    <div data-clean-words data-fade-edges className={cn(size === 'md' && 'border-b border-zinc-800/60', className)}>
      <FadeRow className={cn('flex overflow-x-auto px-1 scrollbar-hide', size === 'md' ? 'gap-5' : 'gap-4')} role="tablist">
        {items.map((item) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={cn(
                'relative flex shrink-0 items-center gap-1.5 whitespace-nowrap transition-colors font-semibold',
                size === 'md' ? 'pb-2.5 pt-1.5 text-[15px]' : 'py-1.5 text-[13px]',
                active ? 'text-white' : 'text-zinc-500',
              )}
            >
              {item.label}
              {item.count ? (
                <span className={cn('tabular-nums', active ? 'text-zinc-300' : 'text-zinc-600')}>{formatCount(item.count)}</span>
              ) : null}
              {active && size === 'md' && (
                <motion.span
                  layoutId={layoutId}
                  className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-white"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
              {active && size === 'sm' && (
                <motion.span
                  layoutId={layoutId}
                  className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-zinc-400"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
            </button>
          );
        })}
      </FadeRow>
    </div>
  );
}

