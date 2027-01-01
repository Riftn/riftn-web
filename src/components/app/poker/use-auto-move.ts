import { useEffect, useRef, useState } from 'react';
import type { PokerHandView, PokerMove } from '@/lib/api/dehub/poker';

export type AutoMove = 'fold' | 'call';

/**
 * A move picked before your turn. It answers every bet until the hand is over
 * or it is tapped off. Fold still checks when that costs nothing.
 */
export function useAutoMove(hand: PokerHandView | null, busy: boolean, play: (move: PokerMove) => void) {
  const [picked, setPicked] = useState<{ hand: number; move: AutoMove } | null>(null);
  const auto = picked && hand && hand.street !== 'done' && picked.hand === hand.number ? picked.move : null;
  const send = useRef(play);
  send.current = play;
  const free = hand?.options?.canCheck, turn = hand?.options ? `${hand.number}-${hand.street}-${hand.pot}` : null;
  const answered = useRef<string | null>(null);
  useEffect(() => {
    if (!turn || !auto || busy || answered.current === turn) return;
    answered.current = turn;
    send.current({ type: free ? 'check' : auto });
  }, [auto, busy, free, turn]);
  const pick = (move: AutoMove) => setPicked(auto === move || !hand ? null : { hand: hand.number, move });
  return { auto, pick };
}
