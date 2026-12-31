/**
 * Animations Context
 * ==================
 * Global setting to enable/disable animations. On by default.
 * When disabled, adds `reduce-motion` class to <html> which CSS uses to kill animations.
 * Persists to localStorage.
 */

import { createContext, useContext, useState, useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { useSyncedPreference } from '@/contexts/UserPreferencesContext';

const STORAGE_KEY = 'show-animations';
const DEFAULT_ANIMATIONS = true;
/** Set once the person has used the switch themselves, on this device or another. */
const CHOSEN_KEY = 'show-animations-chosen';
<<<<<<< origin/main
=======

function readStored() {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}
>>>>>>> origin/p7470

interface AnimationsContextType {
  animationsEnabled: boolean;
  setAnimationsEnabled: (value: boolean) => void;
}

const AnimationsContext = createContext<AnimationsContextType>({
  animationsEnabled: true,
  setAnimationsEnabled: () => {},
});

export function AnimationsProvider({ children }: { children: ReactNode }) {
  const [animationsEnabled, setAnimationsState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored === null ? DEFAULT_ANIMATIONS : stored === 'true';
    } catch {
      return DEFAULT_ANIMATIONS;
    }
  });

  const [chosen, setChosenState] = useState(() => {
    try { return localStorage.getItem(CHOSEN_KEY) === 'true'; } catch { return false; }
  });
  const setChosen = useCallback((value: boolean) => {
    setChosenState(value);
    try {
      if (value) localStorage.setItem(CHOSEN_KEY, 'true');
      else localStorage.removeItem(CHOSEN_KEY);
    } catch { /* ignore */ }
  }, []);

  // Reconcile inbound synced value (server → local) for the signed-in account.
<<<<<<< origin/main
  // An account that never used the switch resets to undefined: on, but not chosen.
=======
  // An account that never used the switch resets to undefined. Then an "on" chosen
  // on this device still counts here, and an "off" goes back to the default.
>>>>>>> origin/p7470
  const applyAnimations = useCallback((v: unknown) => {
    const saved = typeof v === 'boolean' ? v : v === 'true' ? true : v === 'false' ? false : undefined;
    const val = saved ?? DEFAULT_ANIMATIONS;
    setAnimationsState(val);
<<<<<<< origin/main
    setChosen(saved !== undefined);
=======
    if (saved !== undefined) setChosen(true);
    else if (readStored() === 'false') setChosen(false);
>>>>>>> origin/p7470
    try { localStorage.setItem(STORAGE_KEY, String(val)); } catch { /* ignore */ }
  }, [setChosen]);
  const { push: pushAnimations } = useSyncedPreference<boolean | undefined>('animations', animationsEnabled, applyAnimations, undefined);

  const setAnimationsEnabled = useCallback((value: boolean) => {
    setAnimationsState(value);
    setChosen(true);
    try { localStorage.setItem(STORAGE_KEY, String(value)); } catch { /* ignore */ }
    pushAnimations(value);
  }, [pushAnimations, setChosen]);

  // Sync class on <html> element
  useEffect(() => {
    if (animationsEnabled) {
      document.documentElement.classList.remove('reduce-motion');
    } else {
      document.documentElement.classList.add('reduce-motion');
    }
    // Read by lib/new-year.ts, where the person's own "on" outranks the computer's.
    document.documentElement.classList.toggle('motion-chosen', animationsEnabled && chosen);
  }, [animationsEnabled, chosen]);

  const value = useMemo(
    () => ({ animationsEnabled, setAnimationsEnabled }),
    [animationsEnabled, setAnimationsEnabled],
  );

  return (
    <AnimationsContext.Provider value={value}>
      <MotionConfig reducedMotion={animationsEnabled ? 'never' : 'always'}>
        {children}
      </MotionConfig>
    </AnimationsContext.Provider>
  );
}

export const useAnimations = () => useContext(AnimationsContext);
