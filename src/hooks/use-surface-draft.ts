import { useContext, useRef } from 'react';
import { UNSAFE_LocationContext } from 'react-router-dom';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useDraftState, type DraftSetter } from './use-draft-state';

export function draftIdentity(entity: unknown): string | null {
  if (typeof entity === 'string' || typeof entity === 'number') return String(entity);
  if (Array.isArray(entity)) {
    const parts = entity.map(draftIdentity);
    return parts.every(part => part !== null) ? JSON.stringify(parts) : null;
  }
  if (!entity || typeof entity !== 'object') return null;
  const record = entity as Record<string, unknown>;
  for (const key of ['tokenId', 'id', '_id', 'projectId', 'wallet_address', 'address', 'slug']) {
    if (typeof record[key] === 'string' || typeof record[key] === 'number') return `${key}:${record[key]}`;
  }
  return null;
}

/** A search box's field name ("…:search", "…:searchQuery", "wallet:search"). */
export function isSearchField(field: string): boolean {
  return /(?:^|[:.])[a-z]*search(?:Query|Text)?$/i.test(field);
}

/** Source field plus route/entity identity; never use translated labels or render order. */
export function useSurfaceDraft<T>(field: string, initial: T | (() => T), identity?: string | number | null): [T, DraftSetter<T>] {
  const location = useContext(UNSAFE_LocationContext);
  // Cached pages stay mounted while hidden, so the router location here can be
  // another page's. Keep the path this page was last shown at, otherwise every
  // navigation re-keys (and blanks) the hidden page's fields.
  const active = useContext(CachedPageActiveContext);
  const pathname = location?.location.pathname ?? '/';
  const ownPath = useRef(pathname);
  if (active) ownPath.current = pathname;
  const place = identity === undefined ? ownPath.current : identity;
  // Search boxes start empty every time: a saved search came back days later
  // and kept filtering a list (Friends) that looked unsearched.
  const kept = place !== null && !isSearchField(field);
  return useDraftState(kept ? `field:${JSON.stringify([field, place])}` : null, initial);
}
