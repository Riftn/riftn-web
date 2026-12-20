import { useEffect, useRef } from 'react';
import { HomeShortcuts } from '../navigation/HomeShortcuts';
import { StoryShelf } from '../stories/StoryShelf';

// Keep the interactive shelf mounted as the first post comes into view.
export default function PhoneWelcomeShelf({ waiting, resume }: { waiting: boolean; resume: () => void }) {
  const firstPost = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!waiting) return;
    const target = firstPost.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      resume();
      return;
    }
    // The bottom navigation covers the last strip of the viewport.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) resume();
    }, { rootMargin: '0px 0px -52px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [waiting, resume]);
  return (
    <>
      <div className="relative px-2 sm:px-3 pb-3">
        <HomeShortcuts />
        <StoryShelf showCreateAboveActivity={false} />
      </div>
      {waiting && <div ref={firstPost} aria-hidden="true" className="min-h-screen" />}
    </>
  );
}
