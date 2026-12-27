/**
 * Who gets a sideways drag.
 *
 * A page that reads sideways drags itself (swipe back, swipe to reply) used to
 * claim them by cancelling `touchmove`. To allow that, the browser has to ask
 * the page about every touch before it may move the list, so each swipe waited
 * for whatever the page was busy with. `touch-action: pan-y` settles the same
 * question up front: up and down belong to the browser, sideways to the page.
 *
 * iPhones keep the old way. Their back gesture was tuned on it.
 */
export function browserLeavesSideways(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
  return CSS.supports('touch-action', 'pan-y pinch-zoom') && !CSS.supports('-webkit-touch-callout', 'none');
}

/** Zoomed in with two fingers, one finger moves around the zoomed page in every direction. */
export function isPageZoomed(): boolean {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

/** Keeps `html[data-page-zoomed]` true to the zoom; the styles hand sideways back while it is on. */
export function watchPageZoom(): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const sync = () => {
    const zoomed = isPageZoomed();
    if (zoomed !== document.documentElement.hasAttribute('data-page-zoomed')) {
      document.documentElement.toggleAttribute('data-page-zoomed', zoomed);
    }
  };
  sync();
  viewport.addEventListener('resize', sync);
  return () => viewport.removeEventListener('resize', sync);
}
