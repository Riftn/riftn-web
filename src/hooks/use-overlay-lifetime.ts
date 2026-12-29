import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useCardHold } from '@/hooks/use-card-hold';

/** Interactive portals exist only while their owner is open. */
export const OverlayContentPresent = createContext(true);

export function useOverlayLifetime(
  controlledOpen: boolean | undefined,
  defaultOpen: boolean | undefined,
  onOpenChange: ((open: boolean) => void) | undefined,
) {
  const pageActive = useContext(CachedPageActiveContext);
  const [internalOpen, setInternalOpen] = useState(defaultOpen ?? false);
  const open = pageActive && (controlledOpen ?? internalOpen);
  const controlled = controlledOpen !== undefined;
  useCardHold(open);
  const changeRef = useRef(onOpenChange);
  changeRef.current = onOpenChange;

  useEffect(() => {
    if (!pageActive && (controlledOpen ?? internalOpen)) {
      if (!controlled) setInternalOpen(false);
      changeRef.current?.(false);
    }
  }, [pageActive, controlledOpen, internalOpen, controlled]);

  const onChange = useCallback((next: boolean) => {
    if (!controlled) setInternalOpen(next);
    changeRef.current?.(next);
  }, [controlled]);

  // Radix's exiting content still owns RemoveScroll and DismissableLayer.
  // Even a bounded exit swallows the next touch gesture on the feed, and an
  // interrupted animation can keep the invisible backdrop around indefinitely.
  // Release the portal with the close state, not an animation or timer callback:
  // a frozen copy plays the exit (lib/overlay-exit-ghost).
  return { open, onChange, present: open };
}
