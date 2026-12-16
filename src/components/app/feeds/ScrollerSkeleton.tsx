import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { isHomePath } from '@/lib/home-path';

/**
 * The Scroller theme's Home loading state: a black full-screen slide with the
 * author lines and action rail where the real slide puts them, so nothing
 * changes shape when the first post lands. Styles live with the boot shell in
 * index.html (.ssk), which paints the same markup before the app starts.
 *
 * `chrome` is the real header (ScrollerFeed passes its menu or top bar);
 * without it a static placeholder stands in for the menu, top bar and dock.
 */
export function ScrollerSkeleton({ chrome, children }: { chrome?: ReactNode; children?: ReactNode }) {
  // Portalled like the viewer it stands in for, so the app's own header and
  // filter row (same layer, earlier in the page) stay underneath.
  const body = (
    <div className="ssk scroller-empty" data-scroller-skeleton>
      {chrome ?? (
        <>
          <div className="ssk-menu" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <i key={i} />)}</div>
          <div className="ssk-head" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="ssk-nav" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        </>
      )}
      <div className="ssk-stage" aria-hidden="true">
        <div className="ssk-card"><div className="ssk-author"><i /><i /><i /></div></div>
        <div className="ssk-rail"><i /><i /><i /><i /><i /></div>
      </div>
      {children}
    </div>
  );
  return typeof document === 'undefined' ? body : createPortal(body, document.body);
}

/** True while Home will be drawn by the Scroller theme (read before React's theme state exists). */
export function scrollerHomeLoading(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.theme === 'scroller' && isHomePath(window.location.pathname);
}
