import type { RouteObject } from 'react-router-dom';

/** The first part of an address, the way the router compares it, or null when it can't be read. */
function firstPart(path: string): string | null {
  const [, first = ''] = /^\/*([^/]*)/.exec(path)!;
  try { return decodeURIComponent(first).toLowerCase(); } catch { return null; }
}

/** A part that takes any words ("*", ":name") or may be left out ("en?"). */
const OPEN = /^[:*]|\?$/;

/**
 * Only the routes that can match `pathname`, in their own order.
 *
 * The router scores, sorts and tries every route again on each page change:
 * 290 of them, 25 ms on a slow phone in the middle of a tap. A route that
 * begins with another word can't match, so it need not be looked at. Which of
 * the rest wins is still the router's own decision.
 */
export function routesForPath(routes: RouteObject[], pathname: string): RouteObject[] {
  const here = firstPart(pathname);
  if (here === null) return routes;
  const keep = (route: RouteObject): RouteObject | null => {
    const path = route.path?.replace(/^\/+/, '');
    if (path) {
      const [first] = path.split('/');
      return OPEN.test(first) || first.toLowerCase() === here ? route : null;
    }
    if (!route.children) return route;
    // A layout around several addresses: it matches through its children only.
    const children = route.children.map(keep).filter((child): child is RouteObject => !!child);
    return children.length ? { ...route, children } as RouteObject : null;
  };
  return routes.map(keep).filter((route): route is RouteObject => !!route);
}
