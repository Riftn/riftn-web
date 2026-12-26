import type { ReactNode } from 'react';
import { createRoutesFromElements, useRoutes, type Location } from 'react-router-dom';
import { routesForPath } from '@/lib/routes-for-path';

/** `<Routes>` for a long list: the router only gets the routes that can match. */
export function RoutesHere({ location, children }: { location: Location; children: ReactNode }) {
  return useRoutes(routesForPath(createRoutesFromElements(children), location.pathname), location);
}
