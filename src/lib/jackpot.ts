/**
 * The Christmas Jackpot (riftn.com/christmasjackpot). API: riftn-backend src/jackpot.
 * The server owns the clock, the list and the draw; this file only reads it,
 * enters, and redoes the published draw maths so anyone can check it.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiCall } from '@/lib/api/dehub';
import { collectPlayers } from './useJackpotTree';
import { JACKPOT_COPY, type JackpotCopyKey } from '@/lib/jackpot-copy';

export const JACKPOT_SLUG = 'xmas-2026';
const BASE = `/api/jackpot/${JACKPOT_SLUG}`;

export interface JackpotPerson {
  address: string;
  username?: string | null;
  displayName?: string | null;
  avatar?: string | null;
  joinedAt?: string;
  index?: number;
}

export type JackpotStatusName = 'open' | 'locked' | 'drawn' | 'paid' | 'closed' | 'cancelled' | 'refunded';

export interface JackpotStatus {
  slug: string;
  title: string;
  status: JackpotStatusName;
  entry: string;
  pot: string;
  participants: number;
  drawAt: string;
  serverNow: string;
  commitment: string;
  lockedAt?: string;
  participantsHash?: string;
  drand: { chain: string; round?: number };
  watching: number;
  recent: JackpotPerson[];
  you?: {
    entered: boolean;
    joinedAt?: string;
    balance: string;
    canEnter: boolean;
    reason?: string;
    chance?: number;
    won: boolean;
  };
  result?: {
    winner: JackpotPerson;
    prize: string;
    winnerIndex: number;
    paid: boolean;
    paidAt?: string;
    payoutRef?: string;
    drawnAt?: string;
  };
  cancelled?: { at?: string; refunded: boolean };
  /** NFT prizes: a one-of-one for the winner, an "I was there" ornament for every player. */
  nfts?: { winner: JackpotNftArt; entry: JackpotNftArt };
}

export interface JackpotNftArt {
  name: string;
  image: string;
}

export interface JackpotProof {
  slug: string;
  drawId: string;
  status: JackpotStatusName;
  drawAt: string;
  commitment: string;
  seed?: string;
  lockedAt?: string;
  participants?: string[];
  participantsHash?: string;
  drand: { chain: string; round?: number; randomness?: string; signature?: string; url?: string };
  finalHash?: string;
  winnerIndex?: number;
  winner?: string;
  prize?: string;
  payoutRef?: string;
}

// The API answers with the object itself, never a { result } envelope: the
// status carries its own `result` field (the winner), so it must not be unwrapped.
const unwrap = <T,>(payload: unknown): T => payload as T;

/** Live state. Polls faster around the draw so the reveal lands for everyone at once. */
export function useJackpotStatus(signedIn: boolean) {
  return useQuery({
    queryKey: ['jackpot', JACKPOT_SLUG, 'status', signedIn],
    queryFn: async () => {
      const sent = Date.now();
      const data = unwrap<JackpotStatus>(await apiCall(BASE));
      const rtt = Date.now() - sent;
      // Server time minus ours, so every device counts down to the same second.
      const offset = new Date(data.serverNow).getTime() + rtt / 2 - Date.now();
      return { ...data, offset };
    },
    refetchInterval: (query) => {
      const d = query.state.data as (JackpotStatus & { offset: number }) | undefined;
      if (!d) return 5000;
      if (d.status === 'locked' || d.status === 'drawn') return 2000;
      const left = new Date(d.drawAt).getTime() - (Date.now() + d.offset);
      if (d.status === 'open' && left < 5 * 60_000) return 2000;
      return d.status === 'open' ? 8000 : 30_000;
    },
    staleTime: 1000,
  });
}

export function useJackpotPeople(q: string) {
  return useQuery({
    queryKey: ['jackpot', JACKPOT_SLUG, 'people', q],
    queryFn: () => collectPlayers(async offset => unwrap<{ total: number; people: JackpotPerson[] }>(
      await apiCall(`${BASE}/participants`, { params: { q: q || undefined, limit: 2000, offset } }),
    )),
    refetchInterval: 15_000,
    staleTime: 5000,
  });
}

export function useJackpotProof(enabled: boolean, status?: JackpotStatusName) {
  return useQuery({
    queryKey: ['jackpot', JACKPOT_SLUG, 'proof', status],
    queryFn: async () => unwrap<JackpotProof>(await apiCall(`${BASE}/proof`)),
    enabled,
    staleTime: 10_000,
  });
}

export function useEnterJackpot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap<{ already: boolean; joinedAt: string }>(
      await apiCall(`${BASE}/enter`, { method: 'POST', body: {}, requiresAuth: true }),
    ),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['jackpot', JACKPOT_SLUG] });
      void qc.invalidateQueries({ queryKey: ['app-tokens'] });
    },
  });
}

export function useJackpotCopy() {
  const { t, i18n } = useTranslation();
  const copy = JACKPOT_COPY as Record<string, string>;
  const tx = (key: JackpotCopyKey, opts?: Record<string, unknown>) =>
    t(`jackpotPage.${key}`, { defaultValue: copy[key], ...opts });
  return { tx, lang: i18n.language };
}

/** "1000" -> "1,000" (money stays exact). */
export function formatTokens(amount: string | number, lang = 'en'): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return String(amount);
  return n.toLocaleString(lang, { maximumFractionDigits: 2 });
}

export function formatChance(chance: number, lang = 'en'): string {
  const pct = chance * 100;
  const digits = pct >= 10 ? 1 : pct >= 0.1 ? 2 : 4;
  return `${pct.toLocaleString(lang, { maximumFractionDigits: digits })}%`;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Redo the draw from the published numbers: the same steps the server ran
 * (riftn-backend src/jackpot/jackpot-draw.ts). True only when every step
 * matches what was published.
 */
export async function verifyJackpotProof(proof: JackpotProof): Promise<boolean> {
  const { seed, participants, participantsHash, drand, finalHash, winnerIndex, winner } = proof;
  if (!seed || !participants?.length || !drand.randomness || winnerIndex == null) return false;
  if ((await sha256Hex(seed)) !== proof.commitment) return false;
  if ((await sha256Hex(participants.join('\n'))) !== participantsHash) return false;
  const final = await sha256Hex(`${seed}:${drand.randomness}:${participantsHash}`);
  if (final !== finalHash) return false;
  const index = Number(BigInt(`0x${final}`) % BigInt(participants.length));
  return index === winnerIndex && participants[index] === winner;
}

export interface JackpotFriend extends JackpotPerson {
  entered: boolean;
  invited: boolean;
}

/** Friends who follow you and you follow back, for the invite picker. */
export function useJackpotFriends(enabled: boolean) {
  return useQuery({
    queryKey: ['jackpot', JACKPOT_SLUG, 'friends'],
    queryFn: async () => unwrap<{ people: JackpotFriend[]; invitesLeft: number; max: number }>(
      await apiCall(`${BASE}/friends`, { requiresAuth: true }),
    ),
    enabled,
    staleTime: 30_000,
  });
}

export function useInviteToJackpot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (addresses: string[]) => unwrap<{ sent: number; invitesLeft: number }>(
      await apiCall(`${BASE}/invite`, { method: 'POST', body: { addresses }, requiresAuth: true }),
    ),
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['jackpot', JACKPOT_SLUG, 'friends'] }); },
  });
}
