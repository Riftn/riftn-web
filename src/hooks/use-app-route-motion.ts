import { startTransition, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Location } from 'react-router-dom';
import { getSurface } from '@/lib/surface-motion';
import { getRetainedPost, retainedPostId } from '@/lib/retained-post-surface';
import { isHomeFeedRoute } from '@/lib/home-routes';
import { opensLiveRoom } from '@/lib/live-room-route';
import { ROUTE_CONTENT_READY, showRouteLoadingShell, type RouteLoadingShell } from '@/lib/route-loading-shell';

/**
 * Only opening a post gets the loading cover: its page announces readiness and
 * its body is heavy. Tabs, profiles and every other page switch commit straight
 * away and show their own skeleton, so a tab tap never flashes a cover first.
 */
// The post itself only: Info, Duets and Reactions under it never announce
// readiness, so a cover there sat over their own header for seconds.
const COVERED_ROUTE = /^\/(?:app\/)?(?:post|posts|video|newpost)\/[^/]+(?:\/b(?:\/[^/]+)?)?\/?$/;
export function usesLoadingCover(pathname: string): boolean {
  return COVERED_ROUTE.test(pathname);
}

/**
 * This trip moves an already-mounted card. A painted loading cover would hide
 * the very content the reader just selected, including on Back.
 */
function retainedTrip(from: string, to: string): boolean {
  return Boolean((isHomeFeedRoute(from) && getRetainedPost(retainedPostId(to)))
    || (isHomeFeedRoute(to) && getRetainedPost(retainedPostId(from))));
}

function historyIndex(): number {
  return typeof history.state?.idx === 'number' ? history.state.idx : 0;
}

/** Paint the destination shell before scheduling its potentially heavy content. */
export function useAppRouteMotion(location: Location, reducedMotion: boolean | null): Location {
  const { t } = useTranslation();
  const [displayed, setDisplayed] = useState(location);
  const previousIndex = useRef(historyIndex());
  const shell = useRef<RouteLoadingShell | null>(null);
  const generation = useRef(0);
  const destinationKey = useRef(location.key);
  destinationKey.current = location.key;
  const readyKey = useRef<string | null>(null);
  const pendingKey = useRef<string | null>(null);
  // A post link swaps its number for its full address once the post is known.
  // Same post, same history entry: a cover would take away what is being read.
  const arrival = useRef({ key: location.key, index: historyIndex(), renamed: false });
  if (arrival.current.key !== location.key) {
    const index = historyIndex();
    arrival.current = { key: location.key, index, renamed: index === arrival.current.index && usesLoadingCover(displayed.pathname) };
  }
  const surface = getSurface(location.pathname);
  const sameSurface = getSurface(displayed.pathname) === surface;
  const appNavigation = surface === 'app' && sameSurface;
  const covered = appNavigation && displayed.key !== location.key && usesLoadingCover(location.pathname)
    && displayed.pathname !== location.pathname && !arrival.current.renamed && !opensLiveRoom(location.pathname, location.state)
    && !retainedTrip(displayed.pathname, location.pathname);
  // Docs and guides keep the page being read until the next one has loaded.
  const held = surface !== 'app' && sameSurface;

  useLayoutEffect(() => {
    const index = historyIndex();
    const backwards = index < previousIndex.current;
    previousIndex.current = index;
    if (displayed.key === location.key) {
      const cancelled = pendingKey.current !== null && pendingKey.current !== location.key;
      pendingKey.current = null;
      generation.current++;
      if (cancelled) setDisplayed(location);
      if (cancelled || !usesLoadingCover(location.pathname) || readyKey.current === location.key) shell.current?.reveal();
      return;
    }

    const token = ++generation.current;
    pendingKey.current = location.key;
    shell.current?.remove();
    shell.current = null;
    const commit = () => {
      setDisplayed(previous => generation.current === token ? location : previous);
    };
    if (held) {
      startTransition(commit);
      return;
    }
    // Already on screen: this only catches `displayed` up.
    if (!covered) {
      commit();
      return;
    }

    shell.current = showRouteLoadingShell(t('sidebar.post', { defaultValue: 'Post' }), backwards);
    if (!shell.current) {
      commit();
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    // rAF runs before paint. Its following task lets that frame reach screen
    // before React starts work; a transition then keeps input interruptible.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        if (generation.current !== token) return;
        shell.current?.cover();
        startTransition(commit);
      }, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [location, displayed, covered, held, reducedMotion, t]);

  useLayoutEffect(() => {
    const ready = (event: Event) => {
      const key = (event as CustomEvent<string>).detail;
      if (key !== destinationKey.current) return;
      readyKey.current = key;
      shell.current?.reveal();
    };
    window.addEventListener(ROUTE_CONTENT_READY, ready);
    return () => {
      generation.current++;
      shell.current?.remove();
      window.removeEventListener(ROUTE_CONTENT_READY, ready);
    };
  }, []);

  // Everything else shows its page in the same render as the new address. Doing
  // it in a second one drew the whole app twice for every tap and every Back.
  return covered || held ? displayed : location;
}
