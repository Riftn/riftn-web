import { useCallback, useEffect, useRef, useState } from 'react';
import { playBells } from '@/lib/follow-back-chime';

const KEY = 'riftn.poker.muted';
const readMuted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** Two rising notes when it becomes your turn, also from a tab in the background. `turn` names the turn, null while it is somebody else's. */
export function useTurnSound(turn: string | null) {
  const [muted, setMuted] = useState(readMuted);
  const last = useRef(turn);
  useEffect(() => {
    if (turn && turn !== last.current && !muted) playBells([[660, 0, 0.24], [990, 0.11, 0.4]], 0.12);
    last.current = turn;
  }, [muted, turn]);
  const toggle = useCallback(() => setMuted((now) => {
    try { localStorage.setItem(KEY, now ? '0' : '1'); } catch { /* blocked: kept for this visit */ }
    return !now;
  }), []);
  return { muted, toggle };
}
