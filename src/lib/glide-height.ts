/**
 * Text that opens in place ("more" on a caption) grows and shrinks smoothly
 * instead of jumping to its new size, and carries what is below it along.
 */
import { useCallback, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';

const OPEN_MS = 320;
const CLOSE_MS = 240;
const EASE = 'cubic-bezier(0.25, 0.8, 0.25, 1)';

const stillness = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const heightOf = (el: HTMLElement | null) => el?.getBoundingClientRect().height ?? 0;

interface Glide {
  /** Drops the movement where it is; `done` is not called. */
  stop: () => void;
}

/** Moves `el` between two heights, then calls `done`. */
export function glideHeight(
  el: HTMLElement,
  from: number,
  to: number,
  { closing = false, onStep, done }: { closing?: boolean; onStep?: (progress: number) => void; done?: () => void } = {},
): Glide {
  if (typeof el.animate !== 'function' || stillness() || Math.abs(from - to) < 1) {
    onStep?.(1);
    done?.();
    return { stop: () => {} };
  }
  const run = el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    duration: closing ? CLOSE_MS : OPEN_MS,
    easing: EASE,
    // Holds the last frame until the closed text is drawn in its place.
    fill: 'forwards',
  });
  let frame = 0;
  const step = () => {
    onStep?.(run.effect?.getComputedTiming().progress ?? 1);
    frame = requestAnimationFrame(step);
  };
  if (onStep) step();
  run.onfinish = () => {
    cancelAnimationFrame(frame);
    onStep?.(1);
    done?.();
    run.cancel();
  };
  return {
    stop: () => {
      cancelAnimationFrame(frame);
      run.onfinish = null;
      run.cancel();
    },
  };
}

/**
 * For a clamped block that opens to its full text. `ref` is the block itself;
 * `setOpen` draws it open or closed. Returns the function the button calls.
 */
export function useGlideOpen(ref: RefObject<HTMLElement>, setOpen: (open: boolean) => void): (open: boolean) => void {
  const closedHeight = useRef<number | null>(null);
  const glide = useRef<Glide | null>(null);
  return useCallback((open: boolean) => {
    const el = ref.current;
    if (!el) { setOpen(open); return; }
    const from = heightOf(el);
    glide.current?.stop();
    const { overflow } = el.style;
    const settle = () => { el.style.overflow = overflow === 'hidden' ? '' : overflow; };
    if (open) {
      closedHeight.current ??= from;
      flushSync(() => setOpen(true));
      const to = heightOf(el);
      el.style.overflow = 'hidden';
      glide.current = glideHeight(el, from, to, { done: settle });
      return;
    }
    // The full text stays until the block is small again, so it never goes blank.
    const top = el.scrollTop;
    el.style.overflow = 'hidden';
    glide.current = glideHeight(el, from, closedHeight.current ?? from, {
      closing: true,
      onStep: top > 0 ? (progress) => { el.scrollTop = top * (1 - progress); } : undefined,
      done: () => {
        closedHeight.current = null;
        flushSync(() => setOpen(false));
        settle();
      },
    });
  }, [ref, setOpen]);
}
