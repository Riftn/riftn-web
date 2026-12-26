import { createContext, useContext, useEffect, useState, useCallback, useMemo, type ReactNode } from 'react';
import { useSyncedPreference } from '@/contexts/UserPreferencesContext';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';

interface SidebarCollapseContextType {
  isCollapsed: boolean;
  toggleCollapse: () => void;
  setCollapsed: (value: boolean) => void;
  setNarrowed: (value: boolean) => void;
}

const SidebarCollapseContext = createContext<SidebarCollapseContextType>({
  isCollapsed: false,
  toggleCollapse: () => {},
  setCollapsed: () => {},
  setNarrowed: () => {},
});

const STORAGE_KEY = 'sidebar-collapsed';

export function SidebarCollapseProvider({ children }: { children: ReactNode }) {
  const [storedCollapsed, setStoredCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // A page that fills the screen folds the menu while it is open. That is not the visitor's own choice, so it is not saved.
  const [narrowed, setNarrowed] = useState(false);

  const isDesktop = useIsDesktopViewport(storedCollapsed);

  // Reconcile inbound synced value (server → local) for the signed-in account.
  const applyCollapsed = useCallback((v: unknown) => {
    const val = v === true || v === 'true';
    setStoredCollapsed(val);
    try { localStorage.setItem(STORAGE_KEY, String(val)); } catch { /* ignore */ }
  }, []);
  const { push: pushCollapsed } = useSyncedPreference('sidebarCollapsed', storedCollapsed, applyCollapsed, false);

  // Effective value: collapse only active on desktop lg+
  const isCollapsed = isDesktop && (storedCollapsed || narrowed);

  const toggleCollapse = useCallback(() => {
    if (narrowed) {
      setNarrowed(false);
      if (!storedCollapsed) return;
    }
    setStoredCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(STORAGE_KEY, String(next)); } catch { /* ignore */ }
      pushCollapsed(next);
      return next;
    });
  }, [pushCollapsed, narrowed, storedCollapsed]);

  const setCollapsed = useCallback((value: boolean) => {
    setStoredCollapsed(value);
    try { localStorage.setItem(STORAGE_KEY, String(value)); } catch { /* ignore */ }
    pushCollapsed(value);
  }, [pushCollapsed]);

  // Memoised so a route change re-rendering AppLayout does not re-render
  // every consumer (feed cards included) through a fresh value object.
  const value = useMemo(
    () => ({ isCollapsed, toggleCollapse, setCollapsed, setNarrowed }),
    [isCollapsed, toggleCollapse, setCollapsed],
  );

  return (
    <SidebarCollapseContext.Provider value={value}>
      {children}
    </SidebarCollapseContext.Provider>
  );
}

export const useSidebarCollapse = () => useContext(SidebarCollapseContext);

/** Folds the side menu to its icons for as long as the caller is on screen. The menu button still opens it. */
export function useNarrowSidebar() {
  const { setNarrowed } = useSidebarCollapse();
  useEffect(() => {
    setNarrowed(true);
    return () => setNarrowed(false);
  }, [setNarrowed]);
}
