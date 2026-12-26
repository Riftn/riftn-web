import { lazy, Suspense, useEffect, useRef } from 'react';
import { useNavOrder } from '@/lib/nav-order';
import { StoryShelf } from '../stories/StoryShelf';

const HomeShortcuts = lazy(() => import('../navigation/HomeShortcuts').then(m => ({ default: m.HomeShortcuts })));

// Keep the interactive shelf mounted as the first post comes into view.
export default function PhoneWelcomeShelf({ waiting, resume }: { waiting: boolean; resume: () => void }) {
  const pins = useNavOrder('home');
  const firstPost = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!waiting) return;
    const target = firstPost.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      resume();
      return;
    }
    // The floating bar and its inset cover the last 72px. A sliver of
    // the post behind it isn't enough room to read even the author row.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) resume();
    }, { rootMargin: '0px 0px -72px 0px' });
    observer.observe(target);
    // A fast swipe can move a one-pixel sentinel past the viewport between frames.
    const scroll = ({ target: scroller }: Event) => {
      if (scroller === document || (scroller instanceof Element && scroller.contains(target))) resume();
    };
    window.addEventListener('scroll', scroll, { passive: true, capture: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', scroll, true);
    };
  }, [waiting, resume]);
  return (
    <>
      <div className="relative px-2 sm:px-3 pb-3">
        {pins.length > 0 && <Suspense fallback={null}><HomeShortcuts /></Suspense>}
        <StoryShelf showCreateAboveActivity={false} />
      </div>
      {waiting && (
        <div data-welcome-posts-pending aria-hidden="true" className="min-h-screen pt-16">
          <div ref={firstPost} className="h-px" />
        </div>
      )}
    </>
  );
}
