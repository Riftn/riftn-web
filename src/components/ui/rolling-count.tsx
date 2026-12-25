import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import './rolling-count.css';

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A count that rolls to its new value instead of swapping in place. */
export function RollingCount({ value, className, format }: { value: number; className?: string; /** How the number reads, 1.2K for instance. */ format?: (value: number) => string }) {
  const show = format ?? String;
  const prev = useRef(value);
  const [roll, setRoll] = useState<{ from: number; up: boolean; id: number } | null>(null);
  useLayoutEffect(() => {
    if (prev.current === value) return;
    const from = prev.current;
    prev.current = value;
    if (reducedMotion()) return;
    setRoll({ from, up: value > from, id: Date.now() });
    const t = window.setTimeout(() => setRoll(null), 460);
    return () => clearTimeout(t);
  }, [value]);
  if (!roll) return <span className={className}>{show(value)}</span>;
  return (
    <span key={roll.id} className={cn('dehub-roll relative inline-flex overflow-hidden', className)} data-dir={roll.up ? 'up' : 'down'}>
      <span className="dehub-roll-in">{show(value)}</span>
      <span className="dehub-roll-out absolute inset-0" aria-hidden="true">{show(roll.from)}</span>
    </span>
  );
}
