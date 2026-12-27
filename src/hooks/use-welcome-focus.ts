import { startTransition, useEffect, useState } from 'react';

// Locale-only search results open the same welcome screen as the bare root.
// Deep links with actions or fragments still need the feed immediately.
function onWelcomeRoute() {
  const { pathname, search, hash } = window.location;
  return pathname === '/' && !hash && (!search || /^\?hl=[a-z]{2,3}(?:-[a-z]{2,4})?$/i.test(search));
}

// Both default looks use the same phone header and single-column Home feed.
export function supportsPhoneWelcome(theme: string) {
  return theme === 'system' || theme === 'winter';
}

export function isPhoneWelcome() {
  return typeof document !== 'undefined' && document.documentElement.dataset.phoneWelcome === 'on'
    && onWelcomeRoute()
    && typeof IntersectionObserver !== 'undefined';
}

// A tap on sign-in or a Moment should not also start the entire post feed.
// The visibility observer handles normal scrolling. Dismissal, sign-in and
// printing need an explicit signal even if the first row is still offscreen.
export function watchPhoneWelcome(resume: () => void) {
  const sync = () => { if (!isPhoneWelcome()) resume(); };
  const observer = new MutationObserver(sync);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-phone-welcome'] });
  window.addEventListener('beforeprint', resume);
  sync();
  return () => {
    observer.disconnect();
    window.removeEventListener('beforeprint', resume);
  };
}

// The first desktop visit already has a focus layer over the feed. Keep
// navigation and the welcome card live while the obscured panels wait.
export function isWelcomeFocused() {
  return typeof document !== 'undefined' && document.documentElement.dataset.feedLoading === 'on'
    && onWelcomeRoute()
    && window.innerWidth >= 1024;
}

export function useWelcomeFocus() {
  const [waiting, setWaiting] = useState(isWelcomeFocused);
  useEffect(() => {
    if (!waiting) return;
    const resume = () => startTransition(() => setWaiting(false));
    // A navigation click can leave Home cached. Don't mount the entire
    // obscured feed while that click is still travelling to its target.
    const press = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest('[data-desktop-left-rail] a') : null;
      if (link instanceof HTMLAnchorElement && link.origin === window.location.origin && link.pathname !== '/') return;
      resume();
    };
    const hover = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-right-rail-skeleton], [data-feed-pull-content]')) resume();
    };
    const sync = () => { if (!isWelcomeFocused()) resume(); };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-feed-loading'] });
    window.addEventListener('pointermove', hover, { passive: true });
    window.addEventListener('resize', sync);
    window.addEventListener('keydown', resume, true);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('touchstart', press, { passive: true });
    window.addEventListener('beforeprint', resume);
    sync();
    return () => {
      observer.disconnect();
      window.removeEventListener('pointermove', hover);
      window.removeEventListener('resize', sync);
      window.removeEventListener('keydown', resume, true);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('touchstart', press);
      window.removeEventListener('beforeprint', resume);
    };
  }, [waiting]);
  return waiting;
}
