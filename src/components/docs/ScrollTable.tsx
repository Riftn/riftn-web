import type { ReactNode } from 'react';
import { useScrollFadeMask } from '@/components/app/feeds/useScrollFadeMask';
import { cn } from '@/lib/utils';

/** A table too wide for the page scrolls sideways and fades at the side that has more. */
export function ScrollTable({ className, children }: { className?: string; children: ReactNode }) {
  const { ref, style } = useScrollFadeMask<HTMLDivElement>();
  return <div ref={ref} style={style} tabIndex={0} className={cn('overflow-x-auto', className)}>{children}</div>;
}
