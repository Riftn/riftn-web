import { useEffect, useState } from 'react';

/**
 * New Year fireworks (components/app/new-year): 31 December to 2 January, on
 * the visitor's own clock. The app keeps the same days (libs/newYear.ts).
 */
export function isNewYear(now: Date = new Date()): boolean {
  const day = now.getDate();
  return now.getMonth() === 11 ? day === 31 : now.getMonth() === 0 && day <= 2;
}

const FINALE_MS = 30_000;

/** The first half minute of the year, when the sky fills up. */
export function isNewYearFinale(now: Date = new Date()): boolean {
  const start = new Date(now.getFullYear(), 0, 1).getTime();
  return now.getTime() - start < FINALE_MS;
}

/**
 * Whether the show holds still. Riftn's own Animations switch decides once the
 * person has used it; until then the computer's "less motion" setting does.
 */
export function lessMotion(): boolean {
<<<<<<< origin/main
  const { classList } = document.documentElement;
  if (classList.contains('reduce-motion')) return true;
  return !classList.contains('motion-chosen') && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
=======
  return document.documentElement.classList.contains('reduce-motion') || stillByDevice();
}

/** Still because the device asks for less motion, not because the person switched Animations off. */
export function stillByDevice(): boolean {
  const { classList } = document.documentElement;
  return !classList.contains('reduce-motion') && !classList.contains('motion-chosen')
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
>>>>>>> origin/p7470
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
