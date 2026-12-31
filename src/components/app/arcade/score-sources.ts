import { fetchChessLadder, fetchRunBoard } from '@/lib/api/arcade-leaderboard';
import { arcadeBoards, TIMED_GAMES, WON_GAMES } from '@/lib/api/dehub/arcade-boards';
import { chestardState, playCoinState, playCoinsOverview, sillyState, streamWichState, type GamePlayer } from '@/lib/api/dehub/games';
import { fetchArenaBoard } from '@/lib/arena/arena-session';
import { personName, personUsername } from '@/lib/person-name';
import type { ArcadePlace } from './arcade-places';

export interface Score {
  rank: number;
  value: string;
  /** Milliseconds, for a board ranked by time played. */
  time?: number;
  name?: string;
  username?: string;
  wallet?: string;
  provisional?: boolean;
  coin?: string;
}

export interface Standings {
  rows: Score[];
  daily?: Score[];
}

/** A game's page: its top 3, and the 10 after them. */
export const TOP = 3, PAGE = 13;

const player = (who: GamePlayer) => ({
  name: personName(who, ''), username: personUsername(who), wallet: who.address,
});

/** A board the server keeps for a game without a score. */
const kept = (id: string) => async (): Promise<Standings> => {
  const board = (await arcadeBoards())[id];
  return { rows: (board?.rows ?? []).map(({ rank, total, player: who }) => ({
    ...player(who), rank, value: String(total), ...(board.unit === 'time' && { time: total }),
  })) };
};
const each = <T extends string>(ids: readonly T[]) =>
  Object.fromEntries(ids.map(id => [id, kept(id)])) as Record<T, () => Promise<Standings>>;

// The order belongs to each game. A displayed percentage, for example, leaves out the health tie-break.
const sources = {
  'street-slayer': async () => ({
    rows: (await fetchRunBoard('street-slayer', PAGE)).map(({ wallet, value }, i) => ({ rank: i + 1, wallet, value })),
  }),
  'kings-gambit': async () => ({
    rows: (await fetchChessLadder(PAGE)).map(({ wallet, value, provisional }, i) => ({ rank: i + 1, wallet, value, provisional })),
  }),
  chestard: async () => {
    const state = await chestardState(false);
    const scores = (rows: typeof state.leaderboard) => rows.map(({ rank, best, player: who }) => ({
      ...player(who), rank, value: String(best),
    }));
    return { rows: scores(state.leaderboard), daily: state.daily && scores(state.daily.leaderboard) };
  },
  'claude-of-duty': async (signal: AbortSignal) => {
    const { top } = await fetchArenaBoard(signal);
    return { rows: top.map((row, i) => ({
      name: personName(row, ''), username: personUsername(row), wallet: row.address, rank: row.rank ?? i + 1, value: String(row.kills),
    })) };
  },
  sillycoin: async () => ({
    rows: (await sillyState(false)).leaderboard.map(({ rank, totalMined, player: who }) => ({
      ...player(who), rank, value: String(totalMined),
    })),
  }),
  streamwich: async () => ({
    rows: (await streamWichState(false)).leaderboard.map(({ rank, totalEarned, player: who }) => ({
      ...player(who), rank, value: String(totalEarned),
    })),
  }),
  ...each(WON_GAMES),
  ...each(TIMED_GAMES),
  // The overview ranks coins, not their creators. Only read holders for a coin the player opens.
  playcoins: async () => ({
    rows: (await playCoinsOverview(false)).leaderboard.map(({ symbol, name, holders }, i) => ({
      coin: symbol, name, rank: i + 1, value: String(holders),
    })),
  }),
} satisfies Record<string, (signal: AbortSignal) => Promise<Standings>>;

export const holders = async (symbol: string): Promise<Standings> => ({
  rows: (await playCoinState(symbol, false)).leaderboard.map(({ rank, balance, player: who }) => ({
    ...player(who), rank, value: String(balance),
  })),
});

export type GameId = keyof typeof sources;
export const scoreGames = (places: readonly ArcadePlace[]) =>
  (Object.keys(sources) as GameId[]).flatMap(id => {
    const place = places.find(p => p.id === id && !p.soon && !p.external && !p.listing?.hidden);
    if (!place) return [];
    const read: (signal: AbortSignal) => Promise<Standings> = sources[id];
    return [{ id, place, read }];
  });

/** The board over all of them. */
export const ALL_GAMES = 'all';
const PLACES = 10;

/**
 * One table out of boards that count different things: the top 10 of every
 * game score 10 points for first down to 1 for tenth, so no game outweighs
 * another. PlayCoins ranks coins rather than people and stays out.
 */
export function everyGame(boards: readonly { name: string; username: string; rank: number; wallet?: string }[][]): Score[] {
  const totals = new Map<string, Score & { points: number }>();
  for (const board of boards) {
    const seen = new Set<string>();
    for (const { name, username, rank, wallet } of board) {
      const key = username.toLowerCase();
      if (!key || rank > PLACES || seen.has(key)) continue;
      seen.add(key);
      const so = totals.get(key) ?? { rank: 0, value: '', points: 0, name, username, wallet };
      totals.set(key, { ...so, wallet: so.wallet ?? wallet, points: so.points + PLACES + 1 - rank });
    }
  }
  const sorted = [...totals.values()].sort((a, b) => b.points - a.points || a.username!.localeCompare(b.username!)).slice(0, PAGE);
  return sorted.map(({ points, ...row }) => ({ ...row, rank: 1 + sorted.filter(other => other.points > points).length, value: String(points) }));
}
