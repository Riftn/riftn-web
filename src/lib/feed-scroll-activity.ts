const settledListeners = new Set<() => void>();
const startListeners = new Set<() => void>();
let scrolling = false;
let touching = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let detach: (() => void) | undefined;
export const isFeedScrolling = () => scrolling;
/** A finger is on the page. A glide after it lifted does not count. */
export const isFeedTouched = () => touching;

/** How long the page has to be still to count as at rest. */
const REST_MS = 500;

function scheduleSettled() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    if (touching) return;
    scrolling = false;
    settledListeners.forEach(listener => listener());
  }, REST_MS);
}

/** One passive listener set; dimension corrections wait for the gesture and momentum. */
export function subscribeFeedScrollSettled(listener: () => void, onStart?: () => void) {
  if (!detach) {
    const move = () => {
      if (!scrolling) {
        scrolling = true;
        startListeners.forEach(startListener => startListener());
      }
      scheduleSettled();
    };
    const start = () => { touching = true; move(); };
    const end = (event: TouchEvent) => {
      touching = (event.touches?.length ?? 0) > 0;
      if (!touching) scheduleSettled();
    };
    const reset = () => {
      touching = false;
      if (scrolling) scheduleSettled();
    };
    window.addEventListener('blur', reset);
    window.addEventListener('wheel', move, { passive: true, capture: true });
    window.addEventListener('scroll', move, { passive: true, capture: true });
    window.addEventListener('touchstart', start, { passive: true, capture: true });
    window.addEventListener('touchmove', move, { passive: true, capture: true });
    window.addEventListener('touchend', end, { passive: true, capture: true });
    window.addEventListener('touchcancel', end, { passive: true, capture: true });
    detach = () => {
      window.removeEventListener('blur', reset);
      window.removeEventListener('wheel', move, { capture: true });
      window.removeEventListener('scroll', move, { capture: true });
      window.removeEventListener('touchstart', start, { capture: true });
      window.removeEventListener('touchmove', move, { capture: true });
      window.removeEventListener('touchend', end, { capture: true });
      window.removeEventListener('touchcancel', end, { capture: true });
      clearTimeout(timer); timer = undefined; scrolling = false; touching = false;
    };
  }
  settledListeners.add(listener);
  if (onStart) startListeners.add(onStart);
  return () => {
    settledListeners.delete(listener);
    if (onStart) startListeners.delete(onStart);
    if (!settledListeners.size) { detach?.(); detach = undefined; }
  };
}

/** Runs `work` once: when the page has been still for a moment, in a gap the browser has to spare. */
export function afterFeedRests(work: () => void): () => void {
  let idle: number | undefined;
  let done = false;
  const hasIdle = typeof requestIdleCallback === 'function';
  const run = () => {
    if (done) return;
    // A new swipe may have begun while waiting for the gap.
    if (scrolling) { idle = undefined; return; }
    cancel();
    work();
  };
  const ready = () => {
    if (idle === undefined) idle = hasIdle ? requestIdleCallback(run, { timeout: 1000 }) : window.setTimeout(run, 16);
  };
  const off = subscribeFeedScrollSettled(ready, () => clearTimeout(still));
  // Nothing moves yet: no end of a scroll will come to say so.
  const still = scrolling ? undefined : setTimeout(ready, REST_MS);
  const cancel = () => {
    done = true;
    off();
    clearTimeout(still);
    if (idle !== undefined) { if (hasIdle) cancelIdleCallback(idle); else clearTimeout(idle); }
  };
  return cancel;
}
