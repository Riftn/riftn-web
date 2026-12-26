/**
 * Holds the page behind a full sheet still.
 *
 * The log in sheet blurs whatever is behind it. Every pixel that moves back
 * there (falling snow, a turning ring, a scrolling strip) makes the browser
 * blur the whole screen again for every frame, which on a computer without a
 * strong graphics chip is most of the time it has. None of it can be made out
 * through the blur, so it waits until the sheet has gone.
 *
 * Theme backgrounds stop through the background gate. Long and endless
 * animations are slowed to a stop by rate, not paused, so a strip that pauses
 * itself on hover still does afterwards.
 */
import { acquireBackgroundPause } from '@/lib/background-gate';

/** Several can start together; one look finds them all. */
const SETTLE_MS = 120;

/** Anything shorter is a move already on its way to its end; let it finish. */
const LONG_MS = 1000;

/** Parts of the app root that belong to signing in and have to keep moving. */
const KEEPS_MOVING = '[class*="signin-"], [data-login-modal], [data-login-stack]';

function longPageAnimations(): Animation[] {
  const root = document.getElementById('root');
  if (!root || typeof document.getAnimations !== 'function') return [];
  return document.getAnimations().filter((animation) => {
    const effect = animation.effect;
    if (!(effect instanceof KeyframeEffect) || animation.playState !== 'running') return false;
    // Scroll-driven ones hold the feed in place, and only move with the scroll.
    if (animation.timeline !== document.timeline) return false;
    const { iterations, duration } = effect.getTiming();
    if (iterations !== Infinity && !(Number(duration) > LONG_MS)) return false;
    const target = effect.target;
    return !!target && root.contains(target) && !target.closest(KEEPS_MOVING);
  });
}

/** Stops the page behind until the returned function is called. */
export function holdPageStill(): () => void {
  const resumeBackground = acquireBackgroundPause();
  const root = document.getElementById('root');
  const held = new Map<Animation, number>();
  let timer = 0;
  const stop = () => {
    timer = 0;
    for (const animation of longPageAnimations()) {
      if (!animation.playbackRate) continue;
      held.set(animation, animation.playbackRate);
      animation.playbackRate = 0;
    }
  };
  // Also catches what starts later, such as a loader in a page still arriving.
  const stopSoon = () => { timer ||= window.setTimeout(stop, SETTLE_MS); };
  stopSoon();
  root?.addEventListener('animationstart', stopSoon);
  return () => {
    window.clearTimeout(timer);
    root?.removeEventListener('animationstart', stopSoon);
    held.forEach((rate, animation) => { animation.playbackRate = rate; });
    held.clear();
    resumeBackground();
  };
}
