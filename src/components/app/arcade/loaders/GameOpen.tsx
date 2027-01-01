import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { dismissCurtain, dropCurtain, gameAt, keepCurtainFor, raiseCurtain } from './curtain';

/** While the code of a game's page is on its way: the game's loading screen, for somebody who came by a link too. */
export function GameFallback() {
  const { pathname, search } = useLocation();
  const slug = gameAt(pathname, search);
  useLayoutEffect(() => { if (slug) raiseCurtain(slug); }, [slug]);
  return null;
}

/** What a page draws while it still waits for something. */
const WAITING = '[data-skeleton], .theme-skeleton, [data-page-loading], [data-startup-skeleton]';
const waiting = () => [...document.querySelectorAll(WAITING)].some((one) => {
  const { width, height, top, bottom } = one.getBoundingClientRect();
  return width > 0 && height > 0 && top < innerHeight && bottom > 0;
});
/** A page that cannot get its answers still shows itself. */
const PATIENCE_MS = 4000;

/** Goes beside a page that is no hosted game: lets the loading screen go once there is a page to see. */
export function GameOpen({ lobby }: { lobby?: boolean }) {
  useEffect(() => {
    const since = performance.now();
    let calm = 0;
    const timer = window.setInterval(() => {
      calm = waiting() ? 0 : calm + 1;
      if (calm < 2 && performance.now() - since < PATIENCE_MS) return;
      clearInterval(timer);
      dropCurtain(lobby);
    }, 60);
    return () => clearInterval(timer);
  }, [lobby]);
  return null;
}

/** Whoever turns round while a game loads does not take its loading screen along. */
export function CurtainGuard() {
  const { pathname, search } = useLocation();
  useEffect(() => { keepCurtainFor(gameAt(pathname, search)); }, [pathname, search]);
  useEffect(() => {
    window.addEventListener('popstate', dismissCurtain);
    return () => window.removeEventListener('popstate', dismissCurtain);
  }, []);
  return null;
}
