import { useEffect, useRef, useState } from 'react';
import type { PokerHandView, PokerMove } from '@/lib/api/dehub/poker';

/** `checkFold` checks when that is free and folds to a bet. */
export type AutoMove = 'fold' | 'checkFold' | 'call';

/** A move picked before your turn. It plays your next turn in this hand, once, unless it is tapped off. */
export function useAutoMove(hand: PokerHandView | null, busy: boolean, play: (move: PokerMove) => void) {
  const [picked, setPicked] = useState<{ hand: number; move: AutoMove } | null>(null);
  const auto = picked && hand && hand.street !== 'done' && picked.hand === hand.number ? picked.move : null;
  const send = useRef(play);
  send.current = play;
  const free = hand?.options?.canCheck, turn = !!hand?.options;
  useEffect(() => {
    if (!turn || !auto || busy) return;
    setPicked(null);
    send.current({ type: auto === 'fold' ? 'fold' : free ? 'check' : auto === 'call' ? 'call' : 'fold' });
  }, [auto, busy, free, turn]);
  const pick = (move: AutoMove) => setPicked(auto === move || !hand ? null : { hand: hand.number, move });
  return { auto, pick };
}
