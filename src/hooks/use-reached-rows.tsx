import { startTransition, useEffect, useState, type ReactNode } from 'react';

/**
 * A long scrolling row (or list) that holds what somebody can reach, not all
 * there is. The feed settings drew 900 topics to show six, and the phone stood
 * still for half a second every time they were opened.
 *
 * Put `end` after the rows, inside the box that scrolls: it asks for the next
 * ones well before they come into view. `atLeast` keeps rows that have to be
 * there whatever the scroll, such as the picked one.
 */
export function useReachedRows<T>(rows: T[], { first = 36, step = 60, atLeast = 0 } = {}): { shown: T[]; end: ReactNode } {
  const [count, setCount] = useState(first);
  const [mark, setMark] = useState<HTMLElement | null>(null);
  const reach = Math.max(count, atLeast);
  const more = reach < rows.length;

  useEffect(() => {
    if (!mark || !more) return;
    if (typeof IntersectionObserver === 'undefined') { setCount(rows.length); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) startTransition(() => setCount(reach + step));
    }, { root: mark.parentElement, rootMargin: '1200px' });
    observer.observe(mark);
    return () => observer.disconnect();
  }, [mark, more, reach, rows.length, step]);

  return {
    shown: more ? rows.slice(0, reach) : rows,
    end: more ? <span ref={setMark} aria-hidden="true" data-more-rows className="h-px w-px shrink-0" /> : null,
  };
}
