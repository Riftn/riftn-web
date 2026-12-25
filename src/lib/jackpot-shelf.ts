/**
 * The Christmas Jackpot as the activity bar sees it: the prize, the draw time
 * and, for a day after the draw, who won. It reads the public list and proof,
 * not the status: asking for the status counts as watching the jackpot.
 */
import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@/lib/api/dehub/core';
import type { JackpotPerson, JackpotProof } from '@/lib/jackpot';

const BASE = '/api/jackpot/xmas-2026';
export const JACKPOT_PATH = '/christmasjackpot';
export const JACKPOT_KEY = 'jackpot:xmas-2026';
export const JACKPOT_FACE = '/jackpot/face-v2.webp';
export const JACKPOT_SCENE = '/jackpot/winter-v1.webp';
/** Everyone pays the same, so the pot is this times the players. */
const ENTRY = 1000;
const DAY = 86_400_000;
/** The bar stops asking once the result has had its day. */
const LAST_ASK = Date.parse('2026-12-27T00:00:00Z');

export interface ShelfJackpot {
  phase: 'open' | 'drawing' | 'won';
  prize: number;
  players: number;
  drawAt: string;
  winner?: JackpotPerson;
}

type Proof = Pick<JackpotProof, 'status' | 'drawAt' | 'prize' | 'winnerIndex'>;

export function shelfJackpot(proof: Proof, total: number, winner: JackpotPerson | undefined, now: number): ShelfJackpot | null {
  const at = Date.parse(proof.drawAt);
  if (!Number.isFinite(at)) return null;
  const base = { prize: Number(proof.prize) || total * ENTRY, players: total, drawAt: proof.drawAt };
  switch (proof.status) {
    case 'open': return { ...base, phase: at > now ? 'open' : 'drawing' };
    case 'locked': return { ...base, phase: 'drawing' };
    case 'drawn': case 'paid': return winner && now < at + DAY ? { ...base, phase: 'won', winner } : null;
    default: return null;
  }
}

export function useShelfJackpot(enabled: boolean): { jackpot: ShelfJackpot | null; loading: boolean } {
  const { data, isLoading } = useQuery({
    queryKey: ['shelf-jackpot'],
    enabled: enabled && Date.now() < LAST_ASK,
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      const proof = await apiCall<Proof>(`${BASE}/proof`);
      const people = await apiCall<{ total: number; people: JackpotPerson[] }>(`${BASE}/participants`, {
        params: { limit: 1, offset: proof.winnerIndex ?? 0 },
      });
      return { proof, total: people.total, winner: proof.winnerIndex == null ? undefined : people.people[0] };
    },
    refetchInterval: query => {
      const proof = query.state.data?.proof;
      if (!proof) return 120_000;
      if (proof.status !== 'open' && proof.status !== 'locked') return false;
      return Date.parse(proof.drawAt) - Date.now() < 3 * 60_000 ? 10_000 : 60_000;
    },
  });
  return { jackpot: enabled && data ? shelfJackpot(data.proof, data.total, data.winner, Date.now()) : null, loading: isLoading };
}
