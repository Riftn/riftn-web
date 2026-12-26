import { useContext, useEffect, useState, type ReactNode, type RefObject } from 'react';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { CardHoldsContext, type CardHolds } from '@/hooks/use-card-hold';
import { tellCardLater } from '@/lib/card-page-queue';

/** The page that was opened gets the phone to itself first. */
const WITH_PLAYER_MS = 4000;
/** A card without a film or song gives nothing back by hearing it. Most are back on screen before this. */
const WITHOUT_MS = 60_000;

const playersIn = (card: HTMLElement) => [...card.querySelectorAll<HTMLMediaElement>('video, audio')];

/**
 * A film or song that plays, or could start again, on a page that itself stays
 * on screen: behind an open post, or in a tab swapped for another.
 */
function playsInView(card: HTMLElement, players: HTMLMediaElement[]): boolean {
  if (!players.length || !card.closest('[data-page-visible]')) return false;
  if (players.some(player => !player.paused)) return true;
  const box = card.getBoundingClientRect();
  return box.height > 0 && box.bottom > 0 && box.top < window.innerHeight;
}

/**
 * Tells one feed card whether its page is on screen.
 *
 * Leaving a page told every card at once and each drew itself again: half a
 * second of work on a slow phone, right while it opens the page that was asked
 * for. Hidden cards hear it later, one at a time, when nothing else is going on;
 * come back before that and nothing is drawn at all. A card with something open
 * or playing hears it at once. Players on a hidden page are stopped by the page
 * itself (PersistentPageCache).
 */
export function CardPage({ card, children }: { card: RefObject<HTMLElement>; children: ReactNode }) {
  const shown = useContext(CachedPageActiveContext);
  const [holds] = useState<CardHolds>(() => ({ count: 0 }));
  const [told, setTold] = useState(shown);
  if (shown && !told) setTold(true);
  useEffect(() => {
    if (shown || !told) return;
    const tell = () => setTold(false);
    const players = card.current ? playersIn(card.current) : [];
    if (!card.current || holds.count > 0 || playsInView(card.current, players)) { tell(); return; }
    return tellCardLater(tell, players.length ? WITH_PLAYER_MS : WITHOUT_MS);
  }, [shown, told, holds, card]);
  return <CardHoldsContext.Provider value={holds}>
    <CachedPageActiveContext.Provider value={shown || told}>{children}</CachedPageActiveContext.Provider>
  </CardHoldsContext.Provider>;
}
