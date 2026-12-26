import { useCallback, useEffect, useMemo, useRef } from 'react';
import { swallowReleaseClick } from '@/lib/swallow-release-click';

/** The same hold as the feed and the app. */
export const PICTURE_HOLD_MS = 400;
const HOLD_SLOP_PX = 10;

/**
 * Press and hold on a live picture. A finger that moves is a swipe, and the
 * click that follows a hold is not a tap: `held()` is true until the next press.
 */
export function usePictureHold(enabled: boolean, onHold: () => void) {
  const act = useRef(onHold);
  act.current = onHold;
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  const fired = useRef(false);
  const cancel = useCallback(() => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }, []);
  useEffect(() => cancel, [cancel, enabled]);

  const bind = useMemo(() => !enabled ? undefined : {
    style: { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' } as React.CSSProperties,
    onPointerDown: (e: React.PointerEvent) => {
      cancel();
      fired.current = false;
      if (!e.isPrimary || e.button !== 0) return;
      press.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(() => {
          press.current = null;
          fired.current = true;
          swallowReleaseClick();
          act.current();
        }, PICTURE_HOLD_MS),
      };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const start = press.current;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > HOLD_SLOP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // Android's own long-press menu would cancel the hold.
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }, [enabled, cancel]);

  const held = useCallback(() => fired.current, []);
  return { bind, held };
}
