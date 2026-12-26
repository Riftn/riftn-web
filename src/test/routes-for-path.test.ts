import { readFileSync } from 'node:fs';
import { matchRoutes, type RouteObject } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { routesForPath } from '@/lib/routes-for-path';

const id = (() => { let next = 0; return () => `r${next++}`; })();
const at = (path: string, children?: RouteObject[]): RouteObject => ({ id: id(), path, children } as RouteObject);

/** Every address the app knows, as one flat list under the app's own frame. */
const app = readFileSync('src/App.tsx', 'utf8');
const list = app.slice(app.indexOf('<RoutesHere'), app.indexOf('</RoutesHere>'));
const paths = [...new Set([...list.matchAll(/\bpath="([^"]+)"/g)].map(([, path]) => path))];
const top = paths.filter(path => path.startsWith('/')), inApp = paths.filter(path => !path.startsWith('/') && path !== '*');
const routes: RouteObject[] = [
  ...top.filter(path => path !== '/app').slice(0, 20).map(path => at(path)),
  { id: id(), children: [...top.filter(path => path !== '/app').slice(20).map(path => at(path)),
    at('/app', [{ id: id(), index: true }, ...inApp.map(path => at(path))]), at('/:username'), at('*')] },
];

const winner = (from: RouteObject[], pathname: string) => {
  const found = matchRoutes(from, { pathname });
  return found && [found.map(match => match.route.id), found.at(-1)!.params];
};
const fill = (path: string) => path.replace(/:[^/]+/g, 'some-one').replace(/\*$/, 'a/b').replace(/\?/g, '');

describe('the routes handed to the router', () => {
  it('knows the app\'s list', () => { expect(top.length).toBeGreaterThan(150); expect(inApp.length).toBeGreaterThan(30); });

  it('leaves the winner the same for every address', () => {
    const addresses = [...top, ...inApp.map(path => `/app/${path}`)].map(fill)
      .flatMap(path => [path, `${path}/`, path.toUpperCase(), `${path}/deeper/still`]);
    for (const pathname of [...addresses, '/', '//', '//app/wallet', '/someone', '/%61pp/wallet', '/a%2Fb', '/caf%C3%A9', '/%E0%A4%A', '/nothing/like/it']) {
      expect([pathname, winner(routesForPath(routes, pathname), pathname)]).toEqual([pathname, winner(routes, pathname)]);
    }
  });

  it('keeps few', () => {
    const count = (some: RouteObject[]): number => some.reduce((sum, route) => sum + 1 + count(route.children ?? []), 0);
    expect(count(routesForPath(routes, '/someone'))).toBeLessThan(8);
  });

  it('keeps a first part that may be left out', () => {
    const two = [at('en?/about'), at('/about')];
    expect(routesForPath(two, '/about')).toHaveLength(2);
  });
});
