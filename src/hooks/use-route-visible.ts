import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useContext, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';

const subscribe = (changed: () => void) => {
  document.addEventListener('visibilitychange', changed);
  return () => document.removeEventListener('visibilitychange', changed);
};
const visible = () => document.visibilityState !== 'hidden';
export function useDocumentVisible() { return useSyncExternalStore(subscribe, visible, () => true); }

export function useSurfaceVisible() {
  const active = useContext(CachedPageActiveContext);
  const visible = useDocumentVisible();
  return active && visible;
}

export function useRouteVisible(route: 'launchpad' | 'dao' | 'stake' | 'leaderboard' | 'top-100') {
  const { pathname } = useLocation();
  const shown = useSurfaceVisible();
  return shown && new RegExp(`^/(?:app/)?${route}(?:/|$)`).test(pathname);
}
