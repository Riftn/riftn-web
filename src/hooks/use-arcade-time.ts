import { useEffect } from 'react';
import { stillPlaying, TIMED_GAMES } from '@/lib/api/dehub/arcade-boards';

const EVERY_MS = 30_000;

/**
 * Says "still playing" twice a minute while a game is in front, for the games
 * that are ranked by time. The server does the counting. A game in the
 * background or behind another window says nothing.
 */
export function useArcadeTime(slug: string, playing: boolean) {
  const counts = playing && (TIMED_GAMES as readonly string[]).includes(slug);
  useEffect(() => {
    if (!counts) return;
    const say = () => {
      // Focus inside the game's own frame counts as focus here.
      if (!document.hidden && document.hasFocus()) void stillPlaying(slug).catch(() => undefined);
    };
    say();
    const timer = window.setInterval(say, EVERY_MS);
    return () => { window.clearInterval(timer); say(); };
  }, [counts, slug]);
}
