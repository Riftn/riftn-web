import { useEffect, type RefObject } from 'react';
import { subscribeFeedScrollSettled } from '@/lib/feed-scroll-activity';
import { isDesktopPointer } from '@/lib/desktop-pointer';

/**
 * Marks the feed while it scrolls under a mouse that is not moving, until the
 * mouse really moves again. Tiles sliding past the cursor would otherwise zoom
 * in and out one after another (see [data-scroll-parked] in index.css).
 */
export function useScrollParkedPointer(ref: RefObject<HTMLElement>): void {
  useEffect(() => {
    if (!isDesktopPointer()) return;
    const release = (event: PointerEvent) => {
      // Browsers send a pointermove with no movement when content scrolls under the cursor.
      if (!event.movementX && !event.movementY) return;
      document.removeEventListener('pointermove', release);
      ref.current?.removeAttribute('data-scroll-parked');
    };
    const park = () => {
      ref.current?.setAttribute('data-scroll-parked', '');
      document.addEventListener('pointermove', release, { passive: true });
    };
    const unsubscribe = subscribeFeedScrollSettled(() => {}, park);
    return () => {
      unsubscribe();
      document.removeEventListener('pointermove', release);
    };
  }, [ref]);
}
