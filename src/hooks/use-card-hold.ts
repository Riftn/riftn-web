import { createContext, useContext, useEffect } from 'react';

/** How many things in this feed card must hear at once that its page went away. */
export type CardHolds = { count: number };
export const CardHoldsContext = createContext<CardHolds | null>(null);

/**
 * While `held`, the feed card around this is told straight away when its page
 * is left, not once the phone is idle (see feeds/CardPage). For whatever may not
 * go on for even a second behind another page: an open sheet, a song, a live.
 */
export function useCardHold(held: boolean): void {
  const holds = useContext(CardHoldsContext);
  useEffect(() => {
    if (!held || !holds) return;
    holds.count++;
    return () => { holds.count--; };
  }, [held, holds]);
}
