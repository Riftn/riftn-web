import { ArrowUpRight } from 'lucide-react';

/** The "opens elsewhere" arrow. The typed ↗ turns into a blue emoji tile on Windows and Android. */
export function OutArrow() {
  return <ArrowUpRight aria-hidden="true" className="inline-block h-[1em] w-[1em] shrink-0 align-[-0.125em]" />;
}
