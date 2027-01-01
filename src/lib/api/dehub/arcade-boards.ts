/** Leaderboards the server keeps for Arcade games: best score, games won, or time played where there is neither. */
import { apiCall } from './core';
import type { GamePlayer } from './games';

/** Time played is counted in these. The server and the phone app keep the same list. */
export const TIMED_GAMES = [
  'barca', 'home-for-christmas', 'smashed', 'faultline', 'tide-crown', 'gods-eye', 'trenchstar', 'jungle-trail', 'splurge',
] as const;
/** Of those, the ones that show a score when a run ends: ranked by the best one. */
export const SCORED_GAMES = ['home-for-christmas', 'faultline', 'tide-crown'] as const;
/** Ranked by games won against people, bots or the computer. */
export const WON_GAMES = ['okey', 'gratitude', 'spend', 'poker'] as const;

/** Ranked by their matches against other people, on boards of their own. */
export const ONLINE_GAMES = ['kings-gambit', 'claude-of-duty'] as const;

export interface ArcadeBoard {
  /** `time` totals are milliseconds. */
  unit: 'time' | 'wins' | 'metres' | 'points' | 'rating' | 'kills';
  rows: { rank: number; player: GamePlayer; total: number }[];
}
export interface AfterRun extends ArcadeBoard {
  /** Your own row, wherever it is. */
  you: ArcadeBoard['rows'][number] | null;
}

let asking: Promise<Record<string, ArcadeBoard>> | null = null;
/** One answer holds every board, so games read at the same moment share one request. */
export const arcadeBoards = () => asking ??= apiCall<{ boards: Record<string, ArcadeBoard> }>('/api/games/arcade-boards')
  .then(({ boards }) => boards).finally(() => { asking = null; });

/** A game just ended: saves its score and answers with the board and your own place. */
export const afterRun = (game: string, scores?: number[]) =>
  apiCall<AfterRun>('/api/games/arcade-run', { method: 'POST', body: { game, scores }, requiresAuth: true });

export const stillPlaying = (game: string) =>
  apiCall<{ counted: number }>('/api/games/arcade-time', { method: 'POST', body: { game }, requiresAuth: true });
