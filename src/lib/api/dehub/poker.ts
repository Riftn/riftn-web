/** Free poker tables (riftn-backend src/games/poker). The server deals and judges; these send taps and read the table. */
import type { HandName, PokerGame } from '@/lib/poker/cards';
import type { Options, Street } from '@/lib/poker/engine';
import type { Proof } from '@/lib/poker/fair';
import { voiceRecordingFilename } from '@/lib/voice-recording';
import { apiCall, authedUpload, DEHUB_API_BASE } from './core';
import type { GamePlayer } from './games';

export type PokerFormat = 'open' | 'tournament';
export type PokerSticker = 'won' | 'bust' | 'takeThat' | 'bigMoney';

export interface PokerRoom {
  id: string; name: string; game: PokerGame; format: PokerFormat; small: number; big: number; reentries: number;
  badge: string | null; locked: boolean; status: 'waiting' | 'playing' | 'finished'; seated: number; seats: number; players: GamePlayer[];
}
export interface PokerRooms { /** How many seats a room can have. */ sizes?: number[]; rooms: PokerRoom[]; limit: number; mine: string | null; blinds: number[]; badges: string[] }

export interface PokerSeatView {
  seat: number; address: string | null; bot: boolean; name: string | null; username: string | null; avatarImageUrl: string | null;
  stack: number; away: boolean; entries: number; backUntil: number | null; place: number | null;
  /** Free chips for first or second place, once a tournament is over. */
  share?: number;
  playing: boolean; folded: boolean; allIn: boolean; bet: number;
  last: 'fold' | 'check' | 'call' | 'raise' | 'allIn' | 'small' | 'big' | null;
  won: number; best: HandName | null; cards: number[] | null;
}
export interface PokerHandView {
  number: number; street: Street; dealer: number; board: number[]; pot: number; pots: { amount: number; winners: number[] }[];
  turn: number; turnEndsAt: number | null; runOut: number; cards: number[]; best: HandName | null; options: Options | null;
}
export interface PokerLine { id: string; by: string; kind: 'text' | 'sticker' | 'voice'; text: string; seconds?: number; at: number; person?: GamePlayer }
export interface PokerTable {
  id: string; name: string; host: string; youHost: boolean; practice: boolean; game: PokerGame; format: PokerFormat;
  status: 'waiting' | 'playing' | 'finished' | 'closed'; reentries: number; badge: string | null; locked: boolean;
  /** All chips of a tournament, for first and second place. */
  split?: { first: number; second: number } | null;
  small: number; big: number; nextBlinds: { small: number; at: number } | null; mySeat: number | null;
  seats: PokerSeatView[]; hand: PokerHandView | null; next: { root: string; sent: boolean; at: number | null };
  /** How many finished hands can be looked back at. */
  past?: number;
  winner: GamePlayer | null; chat: PokerLine[]; turnSeconds: number; serverTime: number;
}
export interface PokerPast {
  number: number; board: number[]; pot: number; at: number;
  /** `cards` is null for a hand nobody turned over, unless it was your own. -1 is one still face down. */
  seats: { you: boolean; name: string | null; username: string | null; cards: number[] | null; folded: boolean; won: number; best: HandName | null }[];
}
export interface PokerProof extends Proof { number: number; done: boolean }
export interface PokerCreate {
  name?: string; game?: PokerGame; format?: PokerFormat; small?: number; seats?: number; reentries?: number; badge?: string | null; password?: string; practice?: boolean;
}
export type PokerMove = { type: 'fold' | 'check' | 'call' } | { type: 'raise'; to: number };

const TABLES = '/api/games/poker/tables';
const at = (id: string, rest = '') => `${TABLES}/${encodeURIComponent(id)}${rest}`;
const post = <T = { table: PokerTable }>(path: string, body?: object) =>
  apiCall<T>(path, { method: 'POST', body: body as Record<string, unknown>, requiresAuth: true });

export const pokerRooms = (signedIn: boolean) => apiCall<PokerRooms>(TABLES, { requiresAuth: signedIn });
export const pokerCreate = (body: PokerCreate) => post(TABLES, body);
export const pokerGet = (id: string, signedIn: boolean) => apiCall<{ table: PokerTable }>(at(id), { requiresAuth: signedIn });
export const pokerFair = (id: string, signedIn: boolean) => apiCall<PokerProof>(at(id, '/fair'), { requiresAuth: signedIn });
export const pokerHands = (id: string, signedIn: boolean) => apiCall<{ hands: PokerPast[] }>(at(id, '/hands'), { requiresAuth: signedIn });
export const pokerJoin = (id: string, body: { password?: string; seat?: number }) => post(at(id, '/join'), body);
export const pokerLeave = (id: string) => post<{ ok: boolean }>(at(id, '/leave'));
export const pokerStart = (id: string) => post(at(id, '/start'));
export const pokerBack = (id: string) => post(at(id, '/back'));
export const pokerRemove = (id: string, address: string) => post(at(id, '/remove'), { address });
export const pokerAct = (id: string, hand: number, move: PokerMove) => post(at(id, '/action'), { ...move, hand });
/** Turns over your own cards after the hand, counted from the left. */
export const pokerShow = (id: string, hand: number, cards: number[]) => apiCall<{ table: PokerTable }>(at(id, '/show'), { method: 'POST', body: { hand, cards }, requiresAuth: true });
export const pokerNumber = (id: string, root: string, number: string) => post<{ used: boolean }>(at(id, '/number'), { root, number });
export const pokerSay = (id: string, line: { text: string } | { sticker: PokerSticker }) => post(at(id, '/say'), line);
export const pokerSayVoice = (id: string, clip: Blob) => {
  const form = new FormData();
  form.append('voice', clip, voiceRecordingFilename(clip.type));
  return authedUpload<{ table: PokerTable }>(at(id, '/say'), form, { timeoutMs: 30_000 });
};
export const pokerVoiceUrl = (line: string) => `${DEHUB_API_BASE}/api/games/poker/voice/${encodeURIComponent(line)}`;

/** The country block answers with this code. */
export const pokerClosedHere = (error: unknown) => (error as { httpStatus?: number })?.httpStatus === 451;
