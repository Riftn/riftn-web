import { useState, type ReactNode } from 'react';
import { useNextPageAhead } from '@/hooks/use-next-page-ahead';

interface LoadsAheadProps {
  /** Reads the next page, or draws more of a list that has all its rows. */
  onReach: () => unknown;
  /** A page is on its way, or the last one failed and waits for a tap. */
  busy?: boolean;
  /** Rows drawn, for a list that only draws more: it never reports fetching. */
  shown?: number;
  className?: string;
  /** The list's own "Load more" button: only seen when a page is late or failed. */
  children: ReactNode;
}

/**
 * The end of a list with a "Load more" button. The next page comes before a
 * flick gets here, so the list goes on instead of stopping dead at a button.
 */
export function LoadsAhead({ onReach, busy = false, shown, className, children }: LoadsAheadProps) {
  // Far enough that the second page follows the first quietly: a first page is
  // often barely more than a screen, and the first flick would hit its end.
  const [near] = useState(() => Math.round(window.innerHeight * 1.5));
  const ref = useNextPageAhead({ hasNextPage: true, isFetchingNextPage: busy, fetchNextPage: onReach, near, shown });
  return <div ref={ref} className={className}>{children}</div>;
}
