/** Presses whose answer the reader is waiting to see. */
const PRESSES = new Set(['click', 'pointerup', 'mouseup', 'touchend', 'keydown', 'keyup']);
/** Should no frame come (a tab going to the background), work does not wait longer than this. */
const LATEST_MS = 120;

/** Whether the code running now is the answer to a press. */
export function inPress(): boolean {
  return typeof window !== 'undefined' && !!window.event && PRESSES.has(window.event.type);
}

/**
 * Runs heavy work that a tap started right after the browser has drawn the
 * tap's own answer. Outside a tap it runs at once. Returns a cancel for work
 * that is still waiting, or null when it already ran.
 */
export function answerFirst(work: () => void, pressed = inPress()): (() => void) | null {
  if (!pressed || document.visibilityState !== 'visible') {
    work();
    return null;
  }
  let timer = setTimeout(run, LATEST_MS);
  const frame = requestAnimationFrame(() => {
    clearTimeout(timer);
    timer = setTimeout(run, 0);
  });
  function run() {
    cancelAnimationFrame(frame);
    work();
  }
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}
