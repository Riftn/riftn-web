import { unstable_forceFrameRate as drawInSlicesFor } from 'scheduler';

/** Slices while a page opens: 1000 / 40 = 25 ms. */
const OPENING_FPS = 40;
/** A page that is not there by now has other things to wait for. */
const OPENING_MS = 3000;
/** 0 brings back React's own 5 ms. */
const USUAL = 0;
const TOUCHES = ['pointerdown', 'wheel', 'keydown'] as const;

let timer: ReturnType<typeof setTimeout> | undefined;

function opened(): void {
  clearTimeout(timer);
  timer = undefined;
  drawInSlicesFor(USUAL);
  for (const type of TOUCHES) window.removeEventListener(type, opened, true);
}

/**
 * Draw the page that was just asked for in longer slices.
 *
 * React draws a page whose code had to be fetched 5 ms at a time and lets the
 * browser draw a frame in between. On a slow phone that frame costs 15 to 20 ms
 * (loading blocks, snow), so a page of 350 ms work took more than a second.
 * With slices of 25 ms it is there about 0.4 s sooner. The first touch ends it,
 * so a scroll or the next tap never waits for a long slice.
 */
export function openingPage(): void {
  if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches) return;
  clearTimeout(timer);
  timer = setTimeout(opened, OPENING_MS);
  drawInSlicesFor(OPENING_FPS);
  for (const type of TOUCHES) window.addEventListener(type, opened, { capture: true, passive: true });
}
