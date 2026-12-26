import { useEffect, useMemo } from 'react';
import { bringIntoView } from '@/lib/focus-scroll';

// Keep the pending jump on the board so reopening a thread cannot replay it.
export function useRequestCommentScroll(locationKey: string, commentId: string | null) {
  const jump = useMemo(() => {
    let pending = !!commentId;
    let stop: (() => void) | undefined;
    return {
      cancel() { pending = false; },
      stop() { stop?.(); },
      scroll(row: Element) {
        if (!pending) return;
        pending = false;
        stop = bringIntoView(row);
      },
    };
  }, [locationKey, commentId]);

  useEffect(() => {
    if (!commentId) return;
    // The reader can take over before the request or its replies arrive.
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    for (const event of events) window.addEventListener(event, jump.cancel, true);
    return () => {
      for (const event of events) window.removeEventListener(event, jump.cancel, true);
      jump.stop();
    };
  }, [commentId, jump]);

  return jump.scroll;
}
