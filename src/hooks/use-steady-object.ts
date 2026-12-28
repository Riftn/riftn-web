import { useRef } from 'react';

/**
 * The same object for as long as its fields are the same.
 *
 * For what a context hands out. An object made while drawing is new each time,
 * so a provider that is merely drawn again (the app frame is, on every page
 * change) made every part that reads it draw again too: each video on Home,
 * just as a slow phone is busy opening the next page.
 */
export function useSteadyObject<T extends object>(next: T): T {
  const kept = useRef(next);
  if (kept.current !== next && !sameFields(kept.current, next)) kept.current = next;
  return kept.current;
}

function sameFields<T extends object>(a: T, b: T): boolean {
  const names = Object.keys(b) as (keyof T)[];
  return names.length === Object.keys(a).length && names.every(name => name in a && Object.is(a[name], b[name]));
}
