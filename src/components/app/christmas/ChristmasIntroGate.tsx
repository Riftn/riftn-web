import { lazy, Suspense, useState } from 'react';
import { useAnimations } from '@/contexts/AnimationsContext';
import { claimChristmasIntro } from '@/lib/christmas-intro';

const ChristmasIntro = lazy(() => import('./ChristmasIntro'));

/**
 * December only: decides once per page load whether the snowy intro plays
 * (first load of the day, switched on, motion allowed) and loads it only then.
 */
export function ChristmasIntroGate() {
  const { animationsEnabled } = useAnimations();
  const [play, setPlay] = useState(() => {
    if (typeof window === 'undefined' || !animationsEnabled) return false;
    if (/^\/arcade\/santa-dash\/?$/i.test(window.location.pathname)) return false;
    if (navigator.webdriver) return false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    // Not inside someone else's page (embeds, previews).
    try { if (window.self !== window.top) return false; } catch { return false; }
    return claimChristmasIntro();
  });
  if (!play) return null;
  return (
    <Suspense fallback={null}>
      <ChristmasIntro onDone={() => setPlay(false)} />
    </Suspense>
  );
}
