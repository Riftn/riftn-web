/**
 * Signed-out reading ends a little way into any feed (riftn-backend
 * common/util/signed-out-wall.ts: 100 posts). Past that the API answers an
 * empty page flagged `signInRequired`, which ends the feed on its own; this
 * turns it into the sign-in sheet, once a minute at most, so scrolling to the
 * bottom of Explore signed out asks you to sign in the way X does.
 *
 * Lists read their next page thousands of pixels early, so that answer lands
 * while there is still plenty to read: the sheet waits for the end of the page.
 */

export const SIGN_IN_WALL_EVENT = 'riftn:sign-in-wall';
const QUIET_MS = 60_000;
/** How close to the end of the page counts as having reached it. */
const NEAR_END_PX = 400;
let lastAsked = 0;
/** Pages whose list ended at the wall, until the reader gets there. */
const waiting = new Set<string>();

export function isSignInWall(body: unknown): boolean {
  return !!body && typeof body === 'object' && (body as { signInRequired?: unknown }).signInRequired === true;
}

/** Nothing more to scroll: the end of the page, or a viewer open over it that holds the page still. */
function atEnd(): boolean {
  const page = document.documentElement;
  if (page.style.overflow === 'hidden' || document.body.style.overflow === 'hidden') return true;
  return page.scrollHeight - window.innerHeight - window.scrollY <= NEAR_END_PX;
}

function ask(): void {
  const now = Date.now();
  if (now - lastAsked < QUIET_MS) return;
  lastAsked = now;
  window.dispatchEvent(new CustomEvent(SIGN_IN_WALL_EVENT));
}

function onScroll(): void {
  if (!waiting.has(window.location.pathname) || !atEnd()) return;
  waiting.delete(window.location.pathname);
  if (!waiting.size) window.removeEventListener('scroll', onScroll);
  ask();
}

/** Call with any /api/feed response body. Opens the sign-in sheet when it hit the wall and the reader is there. */
export function noteSignInWall(body: unknown): void {
  if (!isSignInWall(body) || typeof window === 'undefined') return;
  if (atEnd()) {
    ask();
    return;
  }
  waiting.add(window.location.pathname);
  window.addEventListener('scroll', onScroll, { passive: true });
}

/** Tests only. */
export function resetSignInWallForTests(): void {
  lastAsked = 0;
  waiting.clear();
  if (typeof window !== 'undefined') window.removeEventListener('scroll', onScroll);
}
