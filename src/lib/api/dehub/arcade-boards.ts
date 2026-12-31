/** Leaderboards for the Arcade games that keep no score of their own: time played, or games won. */
import { apiCall } from './core';
import type { GamePlayer } from './games';

/** Ranked by time played. The server and the phone app keep the same list. */
export const TIMED_GAMES = [
  'barca', 'home-for-christmas', 'smashed', 'faultline', 'tide-crown', 'gods-eye', 'trenchstar', 'jungle-trail', 'splurge',
] as const;
/** Ranked by games won against people, bots or the computer. */
export const WON_GAMES = ['okey', 'gratitude', 'spend'] as const;

export interface ArcadeBoard {
  /** `time` totals are milliseconds. */
  unit: 'time' | 'wins';
  rows: { rank: number; player: GamePlayer; total: number }[];
}

let asking: Promise<Record<string, ArcadeBoard>> | null = null;
/** One answer holds every board, so games read at the same moment share one request. */
export const arcadeBoards = () => asking ??= apiCall<{ boards: Record<string, ArcadeBoard> }>('/api/games/arcade-boards')
  .then(({ boards }) => boards).finally(() => { asking = null; });

export const stillPlaying = (game: string) =>
  apiCall<{ counted: number }>('/api/games/arcade-time', { method: 'POST', body: { game }, requiresAuth: true });
