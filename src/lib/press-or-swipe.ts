import { afterFeedRests } from '@/lib/feed-scroll-activity';

/** A finger that has not moved for this long is pressing, not swiping. */
const HELD_STILL_MS = 140;

/**
 * Getting ready for what a press opens must not cost the swipe that begins the
 * same way: the code behind a post is dozens of files, and starting it as the
 * finger landed froze a slow phone for a quarter of a second and killed the
 * glide. A press starts `work` at once, on the way up or once the finger has
 * stayed put. A swipe leaves it to `afterSwipe`, run once the feed has come to
 * rest. A mouse press is never a swipe.
 */
export function whenPressed(pointerType: string | undefined, work: () => void, afterSwipe?: () => void): void {
  if (pointerType === 'mouse') { work(); return; }
  const finish = (run: (() => void) | undefined) => {
    clearTimeout(timer);
    window.removeEventListener('pointerup', pressed, true);
    window.removeEventListener('pointercancel', swiped, true);
    run?.();
  };
  const pressed = () => finish(work);
  const swiped = () => finish(afterSwipe && (() => { afterFeedRests(afterSwipe); }));
  const timer = setTimeout(pressed, HELD_STILL_MS);
  window.addEventListener('pointerup', pressed, true);
  window.addEventListener('pointercancel', swiped, true);
}

const warmed = new Set<() => void>();

/** For code worth having either way: a swipe brings it in too, once, at rest. */
export function warmOnPress(pointerType: string | undefined, work: () => void): void {
  whenPressed(pointerType, work, warmed.has(work) ? undefined : () => {
    if (warmed.has(work)) return;
    warmed.add(work);
    work();
  });
}
