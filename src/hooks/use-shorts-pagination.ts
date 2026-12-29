import { useEffect, useRef, useState } from 'react';

/** Bound automatic reads while stationary. Moving to another Short gives
 * filtered pages another chance, even if the visible list hasn't grown. */
export function useShortsPagination(index: number, length: number, hasMore?: boolean,
  loading?: boolean, loadMore?: () => void) {
  const attempts = useRef({ index, length, count: 0 });
  const [stalled, setStalled] = useState(false);
  const read = useRef(loadMore);
  read.current = loadMore;
  const available = !!hasMore && !!loadMore;

  useEffect(() => {
    if (attempts.current.index !== index || attempts.current.length !== length || !available) {
      attempts.current = { index, length, count: 0 };
      setStalled(false);
    }
    if (index < length - 4 || !available || loading) return;
    if (attempts.current.count >= 4) {
      setStalled(true);
      return;
    }
    attempts.current.count++;
    read.current?.();
  }, [index, length, available, loading]);

  // A last slide has no next swipe to restart pagination. A tap requests
  // one more page without replaying the clip or changing the selection.
  return stalled && available && !loading && index === length - 1 ? loadMore : undefined;
}
