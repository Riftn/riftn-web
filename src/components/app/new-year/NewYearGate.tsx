import { lazy, Suspense } from 'react';
import { useNewYear } from '@/lib/new-year';

const Show = lazy(() => import('./NewYearShow'));

/** The New Year show. Loads nothing on any other day. */
export function NewYearGate() {
  return useNewYear() ? <Suspense fallback={null}><Show /></Suspense> : null;
}
