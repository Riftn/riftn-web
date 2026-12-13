import { useEffect, useState } from 'react';

// The first desktop visit already has a focus layer over the feed. Keep
// navigation and the welcome card live while the obscured panels wait.
function focused() {
  return typeof document !== 'undefined' && document.documentElement.dataset.feedLoading === 'on'
    && window.location.pathname === '/' && !window.location.search && !window.location.hash
    && window.innerWidth >= 1024;
}

export function useWelcomeFocus() {
  const [waiting, setWaiting] = useState(focused);
  useEffect(() => {
    if (!waiting) return;
    const resume = () => setWaiting(false);
    const hover = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-right-rail-skeleton], [data-feed-pull-content]')) resume();
    };
    const sync = () => { if (!focused()) resume(); };
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-feed-loading'] });
    window.addEventListener('pointermove', hover, { passive: true });
    window.addEventListener('resize', sync);
    window.addEventListener('keydown', resume, true);
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('touchstart', resume, { passive: true });
    window.addEventListener('beforeprint', resume);
    sync();
    return () => {
      observer.disconnect();
      window.removeEventListener('pointermove', hover);
      window.removeEventListener('resize', sync);
      window.removeEventListener('keydown', resume, true);
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('touchstart', resume);
      window.removeEventListener('beforeprint', resume);
    };
  }, [waiting]);
  return waiting;
}
