/**
 * Moving theme backgrounds hold still while a finger scrolls the page.
 *
 * A scene redraws the whole screen up to 60 times a second. While a phone
 * scrolls it has to do that and move the posts, whose frosted cards blur the
 * scene again each time it changes, and the scroll is what suffers. The app
 * lets its scenes rest through a fling; this is the same for phone browsers.
 *
 * Only scrolling that began with a touch counts. A chat that follows its newest
 * line or a strip that moves by itself must not freeze the background.
 */
const PHONE = '(hover: none) and (pointer: coarse)';
/** No scroll event for this long: the page has come to rest. */
const REST_MS = 200;

const listeners = new Set<(resting: boolean) => void>();
let resting = false;
let detach: (() => void) | undefined;

/** The scene should hold the picture it has. */
export const isSceneResting = () => resting;

function set(next: boolean) {
  if (resting === next) return;
  resting = next;
  listeners.forEach(listener => listener(next));
}

function watch(): () => void {
  if (typeof window.matchMedia !== 'function' || !window.matchMedia(PHONE).matches) return () => {};
  let fingers = 0;
  let byHand = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      byHand = fingers > 0;
      set(false);
    }, REST_MS);
  };
  const onTouch = (event: TouchEvent) => {
    fingers = event.touches.length;
    if (fingers) byHand = true;
    // A tap, or a glide already over, has no scroll event left to settle it.
    else settle();
  };
  const onScroll = () => {
    if (!byHand) return;
    set(true);
    settle();
  };
  const options = { capture: true, passive: true };
  window.addEventListener('touchstart', onTouch, options);
  window.addEventListener('touchend', onTouch, options);
  window.addEventListener('touchcancel', onTouch, options);
  window.addEventListener('scroll', onScroll, options);
  return () => {
    window.removeEventListener('touchstart', onTouch, options);
    window.removeEventListener('touchend', onTouch, options);
    window.removeEventListener('touchcancel', onTouch, options);
    window.removeEventListener('scroll', onScroll, options);
    clearTimeout(timer);
    resting = false;
  };
}

export function subscribeSceneRest(listener: (resting: boolean) => void): () => void {
  detach ??= watch();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    detach?.();
    detach = undefined;
  };
}
