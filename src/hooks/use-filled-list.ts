import { startTransition, useEffect, useState } from 'react';

/**
 * A long list that stands there in full a moment later. Its first rows are
 * drawn with the page, the others a few at a time while the phone has nothing
 * better to do: a couple of hundred cards in one go kept a phone busy for
 * seconds before the first of them could be seen.
 *
 * `first` is only read once. Give it as many rows as the page has to be long
 * at once, for whoever comes back to where they were.
 */
export function useFilledList<T>(rows: T[], first: number, step = 8): T[] {
  const [count, setCount] = useState(first);
  const full = count >= rows.length;
  useEffect(() => {
    if (full) return;
    const more = () => startTransition(() => setCount(n => n + step));
    if (!('requestIdleCallback' in window)) {
      const timer = setTimeout(more, 60);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(more, { timeout: 1000 });
    return () => cancelIdleCallback(idle);
  }, [count, full, step]);
  return full ? rows : rows.slice(0, count);
}
