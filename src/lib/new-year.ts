import { useEffect, useState } from 'react';

/** The seasonal show is off, including on future New Year's Days. */
export function isNewYear(_now?: Date): boolean {
  return false;
}

/**
 * Whether the show holds still. Riftn's own Animations switch decides once the
 * person has used it; until then the computer's "less motion" setting does.
 */
export function lessMotion(): boolean {
  return document.documentElement.classList.contains('reduce-motion') || stillByDevice();
}

/** Still because the device asks for less motion, not because the person switched Animations off. */
export function stillByDevice(): boolean {
  const { classList } = document.documentElement;
  return !classList.contains('reduce-motion') && !classList.contains('motion-chosen')
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Starts and ends at local midnight, also in a tab that was asleep. */
export function useNewYear(): boolean {
  const [active, setActive] = useState(() => isNewYear());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timer);
      const now = new Date();
      setActive(isNewYear(now));
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(sync, midnight.getTime() - now.getTime());
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  return active;
}
