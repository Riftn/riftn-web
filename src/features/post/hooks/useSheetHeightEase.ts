import { useLayoutEffect, useRef, type RefObject } from 'react';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const DURATION_MS = 420;

/**
 * Eases a bottom sheet between its old and new height whenever `step`
 * changes, so a sheet that grows (or shrinks) because of what was added to it
 * slides there instead of jumping. Only on a mouse/trackpad screen, and never
 * when the reader asked for reduced motion.
 *
 * The last settled height is kept by a ResizeObserver; when `step` changes,
 * the layout effect runs after the new content is in the DOM but before the
 * observer reports it, so the old height is still known.
 */
export function useSheetHeightEase(ref: RefObject<HTMLElement>, step: unknown, enabled: boolean) {
  const settled = useRef<number | null>(null);
  const running = useRef<Animation | null>(null);
  const node = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el !== node.current) {
      node.current = el;
      settled.current = el ? el.getBoundingClientRect().height : null;
    }
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (!running.current) settled.current = el.getBoundingClientRect().height;
    });
    observer.observe(el);
    return () => observer.disconnect();
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || settled.current === null || !enabled) return;
    // Mid-slide, start from where the sheet is on screen now.
    const from = running.current ? el.getBoundingClientRect().height : settled.current;
    if (typeof el.animate !== 'function') return;
    if (!window.matchMedia?.('(pointer: fine)').matches) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    running.current?.cancel();
    const to = el.getBoundingClientRect().height;
    if (Math.abs(to - from) < 2) return;

    // Both frames lift the cap, so shrinking from a taller sheet does not
    // clip to the new limit on the first frame.
    const animation = el.animate(
      [
        { height: `${from}px`, maxHeight: 'none' },
        { height: `${to}px`, maxHeight: 'none' },
      ],
      { duration: DURATION_MS, easing: EASE },
    );
    running.current = animation;
    const settle = () => {
      if (running.current !== animation) return;
      running.current = null;
      settled.current = el.getBoundingClientRect().height;
    };
    animation.onfinish = settle;
    animation.oncancel = settle;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
}
