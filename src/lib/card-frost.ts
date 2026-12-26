import { useSyncExternalStore } from 'react';

/**
 * Winter's frosted post cards on phones, without a live blur.
 *
 * The cards used to blur whatever was behind them on every frame. Behind them
 * is always the same painting standing still, so the blur was worked out again
 * and again for a picture that never changes, and it was most of what a phone
 * drew while scrolling. The painting is blurred once, ahead of time
 * (assets/winter/portrait-frost), and each card shows the part of it that lies
 * behind the card. The browser itself keeps that part in place as the page
 * scrolls (styles/card-frost.css), so it holds still even while the page is busy.
 *
 * Where a browser can't do that, the cards keep the live blur.
 */
const FITS = '(max-width: 767px) and (orientation: portrait) and (prefers-reduced-motion: no-preference)';
const PLAIN = ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)'];

const listeners = new Set<() => void>();
let stop: (() => void) | undefined;
let picture: 'none' | 'loading' | 'ready' = 'none';
let on = false;

function supported(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
    && CSS.supports('animation-timeline', 'view()')
    // Safari moves these from the page, a frame behind the scroll.
    && !CSS.supports('-webkit-touch-callout', 'none');
}

function loadPicture() {
  if (picture !== 'none') return;
  picture = 'loading';
  void import('@/assets/winter/portrait-frost.json').then(({ default: art }) => {
    const style = document.createElement('style');
    style.dataset.cardFrostArt = '';
    style.textContent = `[data-card-frost] > i::before { border-image-source: url("${art.uri}"); }`;
    document.head.appendChild(style);
    picture = 'ready';
    update();
  }, () => { picture = 'none'; });
}

function update() {
  const wanted = document.documentElement.dataset.theme === 'winter'
    && window.matchMedia(FITS).matches && !PLAIN.some(query => window.matchMedia(query).matches);
  // Not part of opening the app: the cards start on the live blur and change
  // over once the page has a quiet moment.
  if (wanted && picture === 'none') {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(loadPicture, { timeout: 4000 });
    else setTimeout(loadPicture, 1500);
  }
  const next = wanted && picture === 'ready';
  if (next === on) return;
  on = next;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!stop && supported()) {
    const theme = new MutationObserver(update);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const queries = [FITS, ...PLAIN].map(query => window.matchMedia(query));
    queries.forEach(query => query.addEventListener('change', update));
    stop = () => {
      theme.disconnect();
      queries.forEach(query => query.removeEventListener('change', update));
    };
    update();
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { stop?.(); stop = undefined; }
  };
}

export function useCardFrost(): boolean {
  return useSyncExternalStore(subscribe, () => on, () => false);
}
