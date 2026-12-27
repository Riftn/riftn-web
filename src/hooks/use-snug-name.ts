import { useLayoutEffect, useRef } from 'react';

const pen: { context?: CanvasRenderingContext2D | null } = {};

/**
 * How wide a cut name really is: the letters that fit, then the "…". The box
 * of a cut name is as wide as the row allows, usually wider than its words.
 * `widthOf(n)` is the width of the first n letters.
 */
export function snugWidth(letters: number, widthOf: (n: number) => number, dots: number, room: number): number {
  let low = 0;
  let high = letters;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (widthOf(middle) + dots <= room) low = middle;
    else high = middle - 1;
  }
  return low ? Math.min(room, widthOf(low) + dots) : room;
}

function fit(name: HTMLElement) {
  name.style.maxWidth = '';
  const text = name.firstChild;
  if (!(text instanceof Text) || !text.data) return;
  const room = name.clientWidth;
  if (name.scrollWidth <= room) return;
  const context = (pen.context ??= document.createElement('canvas').getContext('2d'));
  if (!context) return;
  const style = getComputedStyle(name);
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  // Whole letters only: an emoji or an accent is never measured in half.
  const ends: number[] = [];
  const Segmenter = (Intl as unknown as { Segmenter?: new () => { segment(text: string): Iterable<{ index: number; segment: string }> } }).Segmenter;
  if (Segmenter) {
    for (const part of new Segmenter().segment(text.data)) ends.push(part.index + part.segment.length);
  } else {
    let end = 0;
    for (const letter of text.data) ends.push(end += letter.length);
  }
  const range = document.createRange();
  range.setStart(text, 0);
  const width = snugWidth(ends.length, n => {
    range.setEnd(text, ends[n - 1]);
    return range.getBoundingClientRect().width;
  }, context.measureText('…').width, room);
  if (width < room) name.style.maxWidth = `${Math.ceil(width * 4 + 1) / 4}px`;
}

/** Keeps a badge right after a name that is cut with "…". Goes on the name; the badge is what follows it. */
export function useSnugName<T extends HTMLElement = HTMLSpanElement>(text: string, badge: string | null | undefined) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const name = ref.current;
    const row = name?.parentElement;
    if (!name || !row || !badge || typeof ResizeObserver === 'undefined') return;
    const run = () => fit(name);
    // Fires once at the start too, before anything is painted.
    const sizes = new ResizeObserver(run);
    sizes.observe(row);
    if (name.nextElementSibling) sizes.observe(name.nextElementSibling);
    document.fonts?.addEventListener?.('loadingdone', run);
    return () => {
      sizes.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', run);
      name.style.maxWidth = '';
    };
  }, [text, badge]);
  return ref;
}
