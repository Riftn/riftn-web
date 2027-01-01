import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, type HTMLAttributes } from 'react';

/** How much of the row dissolves at a side that has more. */
const FADE = 24;

/**
 * Masks the chips that stand at an overflowing edge, never the row: a mask on
 * the row takes the frosted glass away from every chip in it.
 */
function fadeEdges(row: HTMLElement) {
  const more = row.scrollWidth - row.clientWidth;
  const box = row.getBoundingClientRect();
  // Right-to-left rows count scrollLeft from 0 at the right edge down to -more.
  const hiddenLeft = getComputedStyle(row).direction === 'rtl' ? more + row.scrollLeft : row.scrollLeft;
  const left = more > 1 && hiddenLeft > 1;
  const right = more > 1 && more - hiddenLeft > 1;
  const chips = Array.from(row.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
  const spots = chips.map((chip) => chip.getBoundingClientRect());
  chips.forEach((chip, i) => {
    const spot = spots[i];
    const start = left && spot.left < box.left + FADE && spot.right > box.left;
    const end = right && spot.right > box.right - FADE && spot.left < box.right;
    const stops = [
      start ? `transparent ${Math.round(box.left - spot.left)}px, #000 ${Math.round(box.left - spot.left + FADE)}px` : '#000 0px',
      end ? `#000 ${Math.round(box.right - spot.left - FADE)}px, transparent ${Math.round(box.right - spot.left)}px` : '#000 100%',
    ];
    const mask = start || end ? `linear-gradient(to right, ${stops.join(', ')})` : '';
    if ((chip.dataset.fade ?? '') === mask) return;
    if (mask) chip.dataset.fade = mask;
    else delete chip.dataset.fade;
    chip.style.maskImage = mask;
  });
}

/**
 * A row of chips or words that scrolls sideways. A side that has more
 * dissolves into whatever is behind the row, a side at its end stays whole.
 */
export const FadeRow = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  function FadeRow(props, forwarded) {
    const ref = useRef<HTMLDivElement>(null);
    useImperativeHandle(forwarded, () => ref.current as HTMLDivElement);
    useLayoutEffect(() => {
      const row = ref.current;
      if (!row) return;
      let frame = 0;
      const schedule = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => fadeEdges(row));
      };
      const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
      const watch = () => {
        sizes?.disconnect();
        sizes?.observe(row);
        for (const child of Array.from(row.children)) sizes?.observe(child);
        schedule();
      };
      watch();
      const changes = new MutationObserver(watch);
      changes.observe(row, { childList: true });
      row.addEventListener('scroll', schedule, { passive: true });
      return () => {
        cancelAnimationFrame(frame);
        row.removeEventListener('scroll', schedule);
        changes.disconnect();
        sizes?.disconnect();
      };
    }, []);
    return <div {...props} ref={ref} />;
  },
);
