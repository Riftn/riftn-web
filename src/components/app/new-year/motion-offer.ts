import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAnimations } from '@/contexts/AnimationsContext';
import { stillByDevice } from '@/lib/new-year';

const ASKED_KEY = 'new-year-motion-asked';
const TOAST_ID = 'new-year-motion';
/** Gives the page and the account's own settings time to arrive. */
const LOOK_EVERY_MS = 4000;
const STAY_MS = 15_000;

/**
 * Where the device asks for less motion the fireworks stand still. Says so once,
 * with a button that switches Riftn's own Animations on.
 */
export function useMotionOffer(skyShown: boolean) {
  const { t } = useTranslation();
  const { setAnimationsEnabled } = useAnimations();
  const latest = useRef({ t, setAnimationsEnabled });
  latest.current = { t, setAnimationsEnabled };

  useEffect(() => {
    if (!skyShown || !stillByDevice()) return;
    try { if (localStorage.getItem(ASKED_KEY)) return; } catch { return; }
    const timer = window.setInterval(() => {
      // Not behind the welcome panel, and not in a tab nobody is looking at.
      if (document.hidden || (document.documentElement.dataset.feedLoading ?? 'off') !== 'off') return;
      clearInterval(timer);
      if (!stillByDevice()) return;
      try { localStorage.setItem(ASKED_KEY, 'true'); } catch { /* ignore */ }
      const { t: say } = latest.current;
      toast(say('newYearMotion.still', { defaultValue: 'Motion is off on your device' }), {
        id: TOAST_ID,
        duration: STAY_MS,
        action: {
          label: say('newYearMotion.start', { defaultValue: 'Start fireworks' }),
          onClick: () => latest.current.setAnimationsEnabled(true),
        },
      });
    }, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [skyShown]);
}
