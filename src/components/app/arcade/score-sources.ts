import { fetchChessLadder, fetchRunBoard } from '@/lib/api/arcade-leaderboard';
import { chestardState, playCoinState, playCoinsOverview, sillyState, streamWichState, type GamePlayer } from '@/lib/api/dehub/games';
import { fetchArenaBoard } from '@/lib/arena/arena-session';
import { personName, personUsername } from '@/lib/person-name';
import type { ArcadePlace } from './arcade-places';

export interface Score {
  rank: number;
  value: string;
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

const player = (who: GamePlayer) => ({
  name: personName(who, ''), username: personUsername(who), wallet: who.address,
});

// The order belongs to each game. A displayed percentage, for example, leaves out the health tie-break.
const sources = {
  'street-slayer': async () => ({
    rows: (await fetchRunBoard('street-slayer', 10)).map(({ wallet, value }, i) => ({ rank: i + 1, wallet, value })),
  }),
  'kings-gambit': async () => ({
    rows: (await fetchChessLadder(10)).map(({ wallet, value, provisional }, i) => ({ rank: i + 1, wallet, value, provisional })),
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
      name: personName(row, ''), username: personUsername(row), rank: row.rank ?? i + 1, value: String(row.kills),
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
