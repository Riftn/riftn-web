/**
 * Games with friends
 * ==================
 * Correspondence chess (days per move, a push when it is your turn) and
 * Okey 101 tables (four seats, bots fill the empty ones). The server is the
 * only judge of moves; these pages draw what it says and send what you tap.
 * New games may require in-app tokens.
 *
 * @module lib/api/dehub/games
 */
import { translateCopy } from '@/i18n/copy';
import { askConfirm } from '@/lib/ask';
import { apiCall, apiRelayBase, DEHUB_API_BASE } from './core';
import type { SpendAction, SpendCreate, SpendGame, SpendLobby } from '@/lib/spend';

const SPEND_API = '/api/games/spend';
const spendApiPath = (id: string) => SPEND_API + '/' + encodeURIComponent(id);
export const spendList = () => apiCall<SpendLobby>(SPEND_API, { requiresAuth: true });
export const spendGet = (id: string, signedIn: boolean) =>
  apiCall<{ game: SpendGame }>(spendApiPath(id), { requiresAuth: signedIn });
export const spendCreate = async (body: SpendCreate) =>
  apiCall<{ game: SpendGame }>(SPEND_API, { method: 'POST', body: { ...body, ...await playTicket('spend') }, requiresAuth: true });
export const spendAction = (id: string, action: SpendAction) =>
  apiCall<{ game: SpendGame }>(spendApiPath(id) + '/' + action.name, {
    method: 'POST', body: 'body' in action ? action.body : {}, requiresAuth: true,
  });

export type PlayRule = { mode: 'daily' | 'total'; price: number; free: number };
type PlayQuote = PlayRule & { ticket: string; due: number };
const pricingPath = (slug: string) => '/api/games/arcade-price/' + encodeURIComponent(slug);
export const playQuote = (slug: string) => apiCall<PlayQuote>(pricingPath(slug), { requiresAuth: true });
export const savePlayPrice = (slug: string, rule: PlayRule) =>
  apiCall<PlayRule>(pricingPath(slug), { method: 'POST', body: rule, requiresAuth: true });

async function playTicket(slug: string) {
  const { due, ticket } = await playQuote(slug);
  if (due) {
    const confirmed = await askConfirm(
      translateCopy('games.spend.playAsk', { defaultValue: 'Spend {{amount}} tokens to start one game? The creator gets 90% and Riftn gets 10%.', amount: due }),
      { action: translateCopy('games.spend.startTable', { defaultValue: 'Start game' }) },
    );
    if (!confirmed) throw new Error(translateCopy('games.spend.playCancelled', { defaultValue: 'Game cancelled. No tokens spent.' }));
  }
  return { arcadeTicket: ticket };
}

/** The store inside a game: skins and the like, priced and kept by the server. */
export interface GameStore {
  enabled: boolean;
  /** What Riftn keeps of a sale between players, in percent. */
  fee: number;
  /** Players can sell to each other. */
  resale?: boolean;
  least: number;
  most: number;
  items: { id: string; name: string; tier: string; price: number; made: number; left: number }[];
  market: { copy: string; item: string; no: number; ask: number; seller: string | null; mine: boolean; since?: string | null; bid?: number | null; bidding?: boolean }[];
  owned: { copy: string; item: string; no: number; ask: number | null; bid?: number | null }[];
  /** Null when nobody is signed in. */
  balance: number | null;
}
const storePath = (slug: string, tail = '') => `/api/games/store/${encodeURIComponent(slug)}${tail}`;
export const launchChad = (owner: string) =>
  apiCall<{ ticket: string | null }>('/api/games/last-chad-standing/launch', {
    method: 'POST', body: { owner }, requiresAuth: true,
  });

export const gameStore = (slug: string, signedIn: boolean) => apiCall<GameStore>(storePath(slug), { requiresAuth: signedIn });
/** How prices moved and what sold. With `item` or `mine` only the sales come back. */
export interface GameStoreMarket { sales: { item: string; no: number; price: number; at: string; from: string; side?: string }[]; [more: string]: unknown }
export const gameStoreMarket = (slug: string, about: { item?: string; mine?: boolean }, signedIn: boolean) =>
  apiCall<GameStoreMarket>(storePath(slug, `/market${about.mine ? '?mine=1' : about.item ? `?item=${encodeURIComponent(about.item)}` : ''}`), { requiresAuth: signedIn });
export const gameStoreBuy = (slug: string, item: string, tokens: number) =>
  apiCall<GameStore>(storePath(slug, '/buy'), { method: 'POST', body: { item, tokens }, requiresAuth: true });
export const gameStoreAsk = (slug: string, copy: string, ask: number | null) =>
  apiCall<GameStore>(storePath(slug, '/ask'), { method: 'POST', body: { copy, ask }, requiresAuth: true });
export const gameStoreTake = (slug: string, copy: string, tokens: number) =>
  apiCall<GameStore>(storePath(slug, '/take'), { method: 'POST', body: { copy, tokens }, requiresAuth: true });
/** Offer less than the asking price, or take the offer back with null. */
export const gameStoreBid = (slug: string, copy: string, tokens: number | null) =>
  apiCall<GameStore>(storePath(slug, '/bid'), { method: 'POST', body: { copy, tokens }, requiresAuth: true });
export const gameStoreAccept = (slug: string, copy: string, tokens: number) =>
  apiCall<GameStore>(storePath(slug, '/accept'), { method: 'POST', body: { copy, tokens }, requiresAuth: true });

export interface ArcadeListingState {
  hidden: string[];
  editable: string[];
  /** The games that ask tokens for a start. A game that is not in here is free. */
  prices?: Record<string, PlayRule>;
}

export const getArcadeListings = (signedIn: boolean) =>
  apiCall<ArcadeListingState>('/api/games/arcade-listings', { requiresAuth: signedIn });

export const setArcadeListing = (slug: string, hidden: boolean) =>
  apiCall<{ slug: string; hidden: boolean }>(`/api/games/arcade-listings/${encodeURIComponent(slug)}`, {
    method: 'POST',
    requiresAuth: true,
    body: { hidden },
  });

export interface GamePlayer {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
}

export interface ChessGame {
  id: string;
  status: 'pending' | 'active' | 'finished' | 'declined' | 'cancelled';
  createdBy: GamePlayer | null;
  invitee: GamePlayer | null;
  white: GamePlayer | null;
  black: GamePlayer | null;
  creatorColor: 'white' | 'black' | 'random';
  daysPerMove: number;
  fen: string;
  moves: string[];
  lastMove: { from: string; to: string } | null;
  turn: 'w' | 'b';
  inCheck: boolean;
  moveDeadline: string | null;
  result: '1-0' | '0-1' | '1/2-1/2' | null;
  endReason: string | null;
  drawOfferBy: string | null;
  you: 'w' | 'b' | null;
  yourTurn: boolean;
  legal?: Array<{ from: string; to: string; promotion?: string }>;
  /** "Pick your move": the side to move chooses from the engine's top moves. */
  choiceMode?: boolean;
  /** A game against the built-in engine (the other player is "Computer"). */
  vsComputer?: boolean;
  level?: ChessLevel | null;
  /** The moves on offer, shuffled, scores hidden (only for the player on move). */
  choices?: Array<{ from: string; to: string; promotion?: string; san: string }>;
  pickScore?: { w: ChessPickTally; b: ChessPickTally } | null;
  yourLastPick?: ChessPickReveal | null;
  opponentLastPick?: ChessPickReveal | null;
  createdAt: string;
  updatedAt: string;
}

export type ChessLevel = 'easy' | 'normal' | 'strong';

export interface ChessPickTally { points: number; best: number; picks: number }

/** One pick after it was made: every option with its eval and engine line, best first. */
export interface ChessPickReveal {
  ply: number;
  side: 'w' | 'b';
  san: string;
  points: number;
  best: boolean;
  bestSan: string;
  options: Array<{ san: string; eval: string; line: string[]; picked: boolean }>;
}

export interface ChessList {
  games: ChessGame[];
  open: ChessGame[];
  myTurn: number;
  dayChoices: number[];
}

export const chessList = () => apiCall<ChessList>('/api/games/chess', { requiresAuth: true });
export const chessGet = (id: string, signedIn: boolean) =>
  apiCall<{ game: ChessGame }>(`/api/games/chess/${encodeURIComponent(id)}`, { requiresAuth: signedIn });
export const chessCreate = (body: { opponent?: string; days: number; color: 'white' | 'black' | 'random'; choiceMode?: boolean }) =>
  apiCall<{ game: ChessGame }>('/api/games/chess', { method: 'POST', body, requiresAuth: true });
export const chessComputer = (body: { level: ChessLevel; color: 'white' | 'black' | 'random'; choiceMode: boolean }) =>
  apiCall<{ game: ChessGame }>('/api/games/chess/computer', { method: 'POST', body, requiresAuth: true });
export const chessAction = (id: string, action: 'accept' | 'decline' | 'resign') =>
  apiCall<{ game: ChessGame }>(`/api/games/chess/${encodeURIComponent(id)}/${action}`, { method: 'POST', requiresAuth: true });
export const chessMove = (id: string, move: { from: string; to: string; promotion?: string }) =>
  apiCall<{ game: ChessGame }>(`/api/games/chess/${encodeURIComponent(id)}/move`, { method: 'POST', body: move, requiresAuth: true });
export const chessDraw = (id: string, action: 'offer' | 'accept' | 'decline') =>
  apiCall<{ game: ChessGame }>(`/api/games/chess/${encodeURIComponent(id)}/draw`, { method: 'POST', body: { action }, requiresAuth: true });

/** Board squares from a FEN, a8 first. */
export function fenBoard(fen: string): Array<{ square: string; piece: string | null }> {
  const rows = fen.split(' ')[0].split('/');
  const out: Array<{ square: string; piece: string | null }> = [];
  rows.forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        for (let i = 0; i < Number(ch); i++) out.push({ square: `${'abcdefgh'[file++]}${8 - r}`, piece: null });
      } else {
        out.push({ square: `${'abcdefgh'[file++]}${8 - r}`, piece: ch });
      }
    }
  });
  return out;
}

// ------------------------------------------------------------------ okey

export interface OkeySeatView {
  seat: number;
  address: string | null;
  bot: boolean;
  name: string | null;
  username: string | null;
  avatarImageUrl: string | null;
  tiles: number;
  opened: false | 'melds' | 'pairs';
  openedPoints: number;
  discards: number[];
  total: number;
  idleTurns: number;
}

export interface OkeyMeld {
  id: number;
  seat: number;
  kind: 'run' | 'set' | 'pair';
  tiles: number[];
  points: number;
}

export interface OkeyTable {
  id: string;
  name: string;
  locked: boolean;
  status: 'waiting' | 'playing' | 'closed';
  host: string;
  youHost: boolean;
  version: number;
  seats: OkeySeatView[];
  mySeat: number | null;
  hand: number[] | null;
  round: {
    number: number;
    dealer: number;
    indicator: number;
    deckCount: number;
    turn: number;
    phase: 'draw' | 'play';
    takenDiscard: number | null;
    melds: OkeyMeld[];
    lastAction: { seat: number; type: string; tile?: number; at: number } | null;
    over: boolean;
    winner: number | null;
    scores: number[] | null;
    turnEndsAt: number | null;
  } | null;
  turnSeconds: number;
  serverTime: number;
}

export interface OkeyLobbyRow {
  id: string;
  name: string;
  locked: boolean;
  status: 'waiting' | 'playing';
  round: number;
  players: number;
  bots: number;
  openSeats: number;
  seats: Array<{ seat: number; bot: boolean; name: string | null; avatarImageUrl: string | null; empty: boolean }>;
  mine: boolean;
  host: boolean;
}

export const okeyLobby = (signedIn: boolean) =>
  apiCall<{ tables: OkeyLobbyRow[]; turnSeconds: number }>('/api/games/okey/tables', { requiresAuth: signedIn });
export const okeyCreate = async (body: { name?: string; password?: string; withBots?: boolean }) =>
  apiCall<{ table: OkeyTable }>('/api/games/okey/tables', { method: 'POST', body: { ...body, ...await playTicket('okey') }, requiresAuth: true });
export const okeyGet = (id: string, signedIn: boolean) =>
  apiCall<{ table: OkeyTable }>(`/api/games/okey/tables/${encodeURIComponent(id)}`, { requiresAuth: signedIn });
export const okeyJoin = (id: string, body: { password?: string; seat?: number }) =>
  apiCall<{ table: OkeyTable }>(`/api/games/okey/tables/${encodeURIComponent(id)}/join`, { method: 'POST', body, requiresAuth: true });
export const okeyLeave = (id: string) =>
  apiCall<{ ok: boolean }>(`/api/games/okey/tables/${encodeURIComponent(id)}/leave`, { method: 'POST', requiresAuth: true });
export const okeyStart = (id: string) =>
  apiCall<{ table: OkeyTable }>(`/api/games/okey/tables/${encodeURIComponent(id)}/start`, { method: 'POST', requiresAuth: true });
export const okeyNext = (id: string) =>
  apiCall<{ table: OkeyTable }>(`/api/games/okey/tables/${encodeURIComponent(id)}/next`, { method: 'POST', requiresAuth: true });
export type OkeyAction =
  | { type: 'draw'; from: 'deck' | 'discard' }
  | { type: 'putback' }
  | { type: 'lay'; groups: number[][] }
  | { type: 'layoff'; tile: number; meld: number }
  | { type: 'discard'; tile: number };
export const okeyAct = (id: string, action: OkeyAction) =>
  apiCall<{ table: OkeyTable }>(`/api/games/okey/tables/${encodeURIComponent(id)}/action`, { method: 'POST', body: action as unknown as Record<string, unknown>, requiresAuth: true });

/** Colour index 0..3 (red, yellow, blue, black) and number, or a false joker. */
export function tileFace(tile: number): { c: number; n: number; falseJoker: boolean } {
  if (tile >= 104) return { c: -1, n: 0, falseJoker: true };
  return { c: Math.floor(tile / 26), n: (tile % 13) + 1, falseJoker: false };
}

export function okeyOf(indicator: number): { c: number; n: number } {
  const f = tileFace(indicator);
  return { c: f.c, n: f.n === 13 ? 1 : f.n + 1 };
}

export function isOkeyTile(tile: number, indicator: number): boolean {
  if (tile >= 104) return false;
  const f = tileFace(tile);
  const o = okeyOf(indicator);
  return f.c === o.c && f.n === o.n;
}

/** Sort for the rack: by colour then number (runs), or number then colour (sets). */
export function sortTiles(tiles: number[], by: 'runs' | 'sets', indicator?: number): number[] {
  const key = (t: number) => {
    if (indicator !== undefined && t >= 104) {
      const o = okeyOf(indicator);
      return by === 'runs' ? o.c * 100 + o.n : o.n * 10 + o.c;
    }
    const f = tileFace(t);
    if (indicator !== undefined && isOkeyTile(t, indicator)) return 9999;
    return by === 'runs' ? f.c * 100 + f.n : f.n * 10 + f.c;
  };
  return [...tiles].sort((a, b) => key(a) - key(b) || a - b);
}

// ------------------------------------------------------------------ markets

export interface TickerItem {
  id: 'btc' | 'eth' | 'gold';
  label: string;
  price: number;
  change24h: number | null;
}

/**
 * Points of a run or set as the server will count them (preview only; the
 * server decides). Mirrors riftn-backend src/games/okey.engine.ts scoreMeld.
 */
export function meldPoints(tiles: number[], indicator: number): number | null {
  if (tiles.length < 3) return null;
  const wild = tiles.filter((t) => isOkeyTile(t, indicator)).length;
  const fixed = tiles.filter((t) => !isOkeyTile(t, indicator)).map((t) => (t >= 104 ? okeyOf(indicator) : tileFace(t)));
  if (!fixed.length) return null;
  let best: number | null = null;
  if (tiles.length <= 4 && fixed.every((f) => f.n === fixed[0].n) && new Set(fixed.map((f) => f.c)).size === fixed.length) {
    best = fixed[0].n * tiles.length;
  }
  if (fixed.every((f) => f.c === fixed[0].c) && tiles.length <= 13) {
    for (let start = 1; start + tiles.length - 1 <= 14; start++) {
      const free = new Set(Array.from({ length: tiles.length }, (_, i) => start + i));
      let ok = true;
      for (const f of fixed) {
        const slot = f.n === 1 && !free.has(1) && free.has(14) ? 14 : f.n;
        if (!free.has(slot)) { ok = false; break; }
        free.delete(slot);
      }
      if (!ok || free.size !== wild) continue;
      const pts = Array.from({ length: tiles.length }, (_, i) => start + i).reduce((s, v) => s + (v === 14 ? 1 : v), 0);
      if (best === null || pts > best) best = pts;
    }
  }
  return best;
}

export function isPairTiles(tiles: number[], indicator: number): boolean {
  if (tiles.length !== 2) return false;
  const [a, b] = tiles;
  if (isOkeyTile(a, indicator) || isOkeyTile(b, indicator)) return true;
  const fa = a >= 104 ? okeyOf(indicator) : tileFace(a);
  const fb = b >= 104 ? okeyOf(indicator) : tileFace(b);
  return fa.c === fb.c && fa.n === fb.n;
}

// ------------------------------------------------------------------ SillyCoin
// Tap-to-mine idle game. SillyCoins are game points with no value: not a
// token, never connected to a wallet. The server caps taps at 15 a second and
// idle pay at 8 hours (riftn-backend src/games/sillycoin.service.ts).

export type SillyUpgradeKind =
  | 'pick' | 'miner' | 'rig'
  | 'gpu' | 'excavator' | 'farm' | 'quantum' | 'lava' | 'moon' | 'asteroid' | 'dyson' | 'portal' | 'timeloop' | 'multiverse';

export interface SillyUpgrade {
  kind: SillyUpgradeKind;
  level: number;
  cost: number | null;
  maxed: boolean;
  perTap: number;
  perSecond: number;
}

export interface SillyMe {
  balance: number;
  totalMined: number;
  totalSent: number;
  totalReceived: number;
  perTap: number;
  perSecond: number;
  /** The first three upgrades only (what older builds draw). */
  upgrades: SillyUpgrade[];
  /** Every upgrade, including the auto-miner pack. Missing on an older server. */
  allUpgrades?: SillyUpgrade[];
  awayEarned: number;
  awaySeconds: number;
  serverTime: string;
}

export interface SillyTransfer {
  id: string;
  direction: 'in' | 'out';
  other: GamePlayer;
  amount: number;
  note: string | null;
  createdAt: string;
}

export interface SillyBoardRow {
  rank: number;
  player: GamePlayer;
  totalMined: number;
}

export interface SillyState {
  transferNotificationsEnabled?: boolean;
  rules: { maxTapsPerSecond: number; offlineCapHours: number; maxLevel: number };
  me: SillyMe | null;
  transfers: SillyTransfer[];
  leaderboard: SillyBoardRow[];
}

export const sillyState = (signedIn: boolean) => apiCall<SillyState>('/api/games/sillycoin', { requiresAuth: signedIn });
export const sillySetTransferNotifications = (enabled: boolean) =>
  apiCall<{ enabled: boolean }>('/api/games/sillycoin/transfer-notifications', { method: 'POST', body: { enabled }, requiresAuth: true });
export const sillyMine = (taps: number) =>
  apiCall<{ me: SillyMe; accepted: number }>('/api/games/sillycoin/mine', { method: 'POST', body: { taps }, requiresAuth: true });
export const sillyUpgrade = (kind: SillyUpgradeKind, taps: number) =>
  apiCall<{ me: SillyMe }>('/api/games/sillycoin/upgrade', { method: 'POST', body: { kind, taps }, requiresAuth: true });
export const sillySend = (body: { to: string; amount: number; note?: string; taps: number }) =>
  apiCall<{ me: SillyMe; transfer: SillyTransfer }>('/api/games/sillycoin/send', { method: 'POST', body, requiresAuth: true });

/** Local stand-in for signed-out players: the same upgrade prices as the server. */
export const SILLY_UPGRADES: Record<SillyUpgradeKind, { base: number; growth: number; perTap: number; perSecond: number }> = {
  pick: { base: 20, growth: 1.55, perTap: 1, perSecond: 0 },
  miner: { base: 50, growth: 1.45, perTap: 0, perSecond: 1 },
  rig: { base: 1500, growth: 1.5, perTap: 0, perSecond: 10 },
  gpu: { base: 12_000, growth: 1.35, perTap: 0, perSecond: 50 },
  excavator: { base: 75_000, growth: 1.35, perTap: 0, perSecond: 200 },
  farm: { base: 400_000, growth: 1.35, perTap: 0, perSecond: 800 },
  quantum: { base: 2_200_000, growth: 1.35, perTap: 0, perSecond: 3_200 },
  lava: { base: 12_000_000, growth: 1.35, perTap: 0, perSecond: 13_000 },
  moon: { base: 70_000_000, growth: 1.35, perTap: 0, perSecond: 50_000 },
  asteroid: { base: 400_000_000, growth: 1.35, perTap: 0, perSecond: 200_000 },
  dyson: { base: 2_400_000_000, growth: 1.35, perTap: 0, perSecond: 800_000 },
  portal: { base: 15_000_000_000, growth: 1.35, perTap: 0, perSecond: 3_200_000 },
  timeloop: { base: 100_000_000_000, growth: 1.35, perTap: 0, perSecond: 13_000_000 },
  multiverse: { base: 700_000_000_000, growth: 1.35, perTap: 0, perSecond: 50_000_000 },
};

// ------------------------------------------------------------ Gratitude pen pals
// Two players take turns saying one thing they are grateful for. The server
// turns away repeats (riftn-backend src/games/gratitude.check.ts) without
// using the turn, and whoever lets their turn time run out loses.

export interface GratitudeLine {
  n: number;
  by: string;
  text: string;
  at: string;
}

export interface GratitudeGame {
  id: string;
  status: 'pending' | 'active' | 'finished' | 'declined' | 'cancelled';
  createdBy: GamePlayer | null;
  invitee: GamePlayer | null;
  players: GamePlayer[];
  daysPerTurn: number;
  lineCount: number;
  lines?: GratitudeLine[];
  lastLine: { by: string; text: string; at: string } | null;
  turn: GamePlayer | null;
  turnDeadline: string | null;
  winner: GamePlayer | null;
  endReason: 'timeout' | 'gave_up' | null;
  you: string | null;
  yourTurn: boolean;
  maxChars: number;
  /** Played against the computer (it plays as @assistant). */
  vsComputer?: boolean;
  level?: GratitudeLevel | null;
  /** Turn time in seconds for computer games (60, 300 or 86400). */
  turnSeconds?: number | null;
  createdAt: string;
  updatedAt: string;
}

export type GratitudeLevel = 'easy' | 'normal' | 'hard';

export interface GratitudeList {
  games: GratitudeGame[];
  open: GratitudeGame[];
  myTurn: number;
  dayChoices: number[];
}

export interface GratitudeCheck {
  ok: boolean;
  reason?: 'empty' | 'short' | 'long' | 'link' | 'repeat';
  repeatOf?: number | null;
  message?: string;
}

const gratitudePath = (id: string, tail = '') => `/api/games/gratitude/${encodeURIComponent(id)}${tail}`;
export const gratitudeList = () => apiCall<GratitudeList>('/api/games/gratitude', { requiresAuth: true });
export const gratitudeGet = (id: string, signedIn: boolean) => apiCall<{ game: GratitudeGame }>(gratitudePath(id), { requiresAuth: signedIn });
export const gratitudeCreate = async (body: { opponent?: string; days?: number; computer?: boolean; level?: GratitudeLevel; turnSeconds?: number }) =>
  apiCall<{ game: GratitudeGame }>('/api/games/gratitude', { method: 'POST', body: { ...body, ...await playTicket('gratitude') }, requiresAuth: true });
export const gratitudeAction = (id: string, action: 'accept' | 'decline' | 'give-up') =>
  apiCall<{ game: GratitudeGame }>(gratitudePath(id, `/${action}`), { method: 'POST', requiresAuth: true });
export const gratitudeWrite = (id: string, text: string) =>
  apiCall<{ game: GratitudeGame }>(gratitudePath(id, '/line'), { method: 'POST', body: { text }, requiresAuth: true });
export const gratitudeCheck = (id: string, text: string) =>
  apiCall<GratitudeCheck>(gratitudePath(id, '/check'), { method: 'POST', body: { text }, requiresAuth: true });

// ------------------------------------------------------------------ Chestard
// Dice-drop arcade game. The server rolls every die one at a time
// (riftn-backend src/games/chestard.service.ts), so the top 10 is real games.

export interface ChestardRun {
  id: string;
  heights: number[];
  score: number;
  lines: number;
  drops: number;
  over: boolean;
}

export interface ChestardRoll extends ChestardRun {
  die: number;
  column: number;
  landedRow: number;
  points: number;
  cleared: boolean;
  bonus: number;
  newBest: boolean;
}

export interface ChestardBoardRow {
  rank: number;
  player: GamePlayer;
  best: number;
  lines: number;
}

export interface ChestardState {
  rules: { cols: number; rows: number; lineBonus: number };
  me: { best: number; bestLines: number; games: number } | null;
  run: ChestardRun | null;
  leaderboard: ChestardBoardRow[];
  daily?: { endsAt: string; leaderboard: ChestardBoardRow[] };
}

export const chestardState = (signedIn: boolean) => apiCall<ChestardState>('/api/games/chestard', { requiresAuth: signedIn });
export const chestardStart = async () => apiCall<{ run: ChestardRun }>('/api/games/chestard/start', { method: 'POST', body: await playTicket('chestard'), requiresAuth: true });
export const chestardRoll = (id: string) =>
  apiCall<{ roll: ChestardRoll }>(`/api/games/chestard/${encodeURIComponent(id)}/roll`, { method: 'POST', requiresAuth: true });

export interface SplurgeEntry {
  turnId: string;
  amount: number;
  currency: string;
  item: string;
}

export interface SplurgeHistory {
  entries: SplurgeEntry[];
  nextCursor: string | null;
}

export const getSplurgeHistory = (owner: string, before: string | null) =>
  apiCall<SplurgeHistory>('/api/games/splurge', { params: { owner, before: before ?? undefined }, requiresAuth: true });
export const saveSplurgeEntry = (owner: string, entry: SplurgeEntry) =>
  apiCall<{ entry: SplurgeEntry }>('/api/games/splurge', { method: 'POST', params: { owner }, body: { ...entry }, requiresAuth: true });

// ------------------------------------------------------------------ StreamWich
// Coins earned only by streaming on Riftn: the server pays every live minute
// (1 a second times your boosts) while someone else watches, or during a new
// streamer's first 10 hours live. No value, no wallet
// (riftn-backend src/streamwich).

export type StreamWichUpgradeKind = 'mic' | 'light' | 'cam' | 'crew' | 'studio';
export type StreamWichSkin = 'classic' | 'paper' | 'neon' | 'synthwave';
export type StreamWichReason = 'viewers' | 'grace' | 'no-viewers' | 'paused';

export interface StreamWichLive {
  streamId: string;
  viewers: number;
  earning: boolean;
  reason: StreamWichReason;
  coins: number;
  nextPayAt: string;
}

export interface StreamWichMe {
  balance: number;
  totalEarned: number;
  totalSent: number;
  totalReceived: number;
  multiplier: number;
  perSecond: number;
  perMinute: number;
  streamedSeconds: number;
  graceSecondsLeft: number;
  upgrades: Array<{ kind: StreamWichUpgradeKind; level: number; boost: number; cost: number | null; maxed: boolean }>;
  skin: StreamWichSkin;
  skins: Array<{ id: StreamWichSkin; cost: number; owned: boolean }>;
  pet: { has: boolean; cost: number; perDay: number; today: number };
  live: StreamWichLive | null;
  lastPaidAt: string | null;
  lastPaidCoins: number;
  serverTime: string;
}

export interface StreamWichState {
  rules: { basePerSecond: number; graceHours: number; maxLevel: number; petSnackCost: number; petSnacksPerDay: number };
  me: StreamWichMe | null;
  transferNotificationsEnabled: boolean;
  transfers: SillyTransfer[];
  leaderboard: Array<{ rank: number; player: GamePlayer; totalEarned: number }>;
}

export interface StreamWichMeter {
  balance: number;
  perSecond: number;
  perMinute: number;
  graceSecondsLeft: number;
  lastPaidAt: string | null;
  lastPaidCoins: number;
  skin: StreamWichSkin;
  live: StreamWichLive | null;
  serverTime: string;
}

const SW_API = '/api/games/streamwich';
export const streamWichState = (signedIn: boolean) => apiCall<StreamWichState>(SW_API, { requiresAuth: signedIn });
export const streamWichMeter = () => apiCall<StreamWichMeter>(`${SW_API}/meter`, { requiresAuth: true });
export const streamWichSetTransferNotifications = (enabled: boolean) =>
  apiCall<{ enabled: boolean }>(`${SW_API}/transfer-notifications`, { method: 'POST', body: { enabled }, requiresAuth: true });
export const streamWichUpgrade = (kind: StreamWichUpgradeKind) =>
  apiCall<{ me: StreamWichMe }>(`${SW_API}/upgrade`, { method: 'POST', body: { kind }, requiresAuth: true });
export const streamWichSkin = (skin: StreamWichSkin) =>
  apiCall<{ me: StreamWichMe }>(`${SW_API}/skin`, { method: 'POST', body: { skin }, requiresAuth: true });
export const streamWichFeedPet = () =>
  apiCall<{ me: StreamWichMe }>(`${SW_API}/pet-food`, { method: 'POST', requiresAuth: true });
export const streamWichSend = (body: { to: string; amount: number; note?: string }) =>
  apiCall<{ me: StreamWichMe; transfer: SillyTransfer }>(`${SW_API}/send`, { method: 'POST', body, requiresAuth: true });

// ------------------------------------------------------------------ PlayCoins
// Play coins people make in the Arcade, each played like SillyCoin. Game
// points only: never a token, never a real wallet (riftn-backend
// src/games/playcoin.service.ts). One coin per person.

export interface PlayCoinAccent { rim: string; face: string; ink: string }

export interface PlayCoin {
  symbol: string;
  name: string;
  seed: number;
  /** Server path of the generated picture; use `playCoinArtUrl`. */
  art: string;
  accent: PlayCoinAccent;
  /** The picture was drawn from the name ("Draw it for me"), not a seed pattern. */
  drawn?: boolean;
  creator: GamePlayer;
  holders: number;
  supply: number;
  createdAt: string;
  rank?: number;
  hidden?: boolean;
}

export interface PlayWalletGame { kind: 'sillycoin' | 'streamwich'; symbol: string; name: string; balance: number; perSecond: number }
export interface PlayWalletCoin { kind: 'playcoin'; symbol: string; name: string; art: string; accent: PlayCoinAccent; mine: boolean; balance: number; perSecond: number }
export interface PlayWallet { games: PlayWalletGame[]; playcoins: PlayWalletCoin[] }

export interface PlayCoinsOverview {
  leaderboard: PlayCoin[];
  mine: PlayCoin | null;
  wallet: PlayWallet | null;
}

export interface PlayCoinHolderRow { rank: number; player: GamePlayer; balance: number }

export interface PlayCoinState {
  coin: PlayCoin;
  rules: { maxTapsPerSecond: number; offlineCapHours: number; maxLevel: number };
  me: SillyMe | null;
  transfers: SillyTransfer[];
  leaderboard: PlayCoinHolderRow[];
}

const PC_API = '/api/games/playcoins';
const pcPath = (symbol: string, tail = '') => `${PC_API}/${encodeURIComponent(symbol.toUpperCase())}${tail}`;

/** The generated coin picture for a seed (or a server art path).
 *  The API marks these same-origin, so an <img> only loads them through the site's own relay. */
export const playCoinArtUrl = (seedOrPath: number | string) =>
  `${apiRelayBase()}${typeof seedOrPath === 'number' ? `${PC_API}/art/${seedOrPath}.png` : seedOrPath}`;
/** "Moon cat (MOON)", or just the name when the short one is the same word. */
export const playCoinTitle = ({ name, symbol }: { name: string; symbol: string }) =>
  sameCoinName(name, symbol) ? name : `${name} (${symbol})`;
export const sameCoinName = (name: string, symbol: string) => name.replace(/\s+/g, '').toLowerCase() === symbol.toLowerCase();
/** A fresh picture to try: same range the server accepts. */
export const randomPlayCoinSeed = () => 1 + Math.floor(Math.random() * 2_147_483_646);

export const playCoinsOverview = (signedIn: boolean) => apiCall<PlayCoinsOverview>(PC_API, { requiresAuth: signedIn });
export const playCoinCreate = (body: { name: string; symbol: string; seed: number; picture?: string }) =>
  apiCall<{ coin: PlayCoin }>(PC_API, { method: 'POST', body, requiresAuth: true });
export const playCoinState = (symbol: string, signedIn: boolean) => apiCall<PlayCoinState>(pcPath(symbol), { requiresAuth: signedIn });
export const playCoinSetLook = (symbol: string, look: { seed: number } | { picture: string }) =>
  apiCall<{ coin: PlayCoin }>(pcPath(symbol, '/look'), { method: 'POST', body: look, requiresAuth: true });

/**
 * "Draw it for me": four coin pictures drawn from the coin's name plus an
 * optional style line (riftn-web edge function playcoin-draw). Free, capped
 * per day. Pass a picked one as `picture` to create or set-look.
 */
export async function playCoinDraw(name: string, style: string): Promise<{ pictures: string[]; left: number }> {
  const { invokeAi, readFunctionError } = await import('@/lib/ai-invoke');
  const { data, error } = await invokeAi<{ pictures?: string[]; left?: number; error?: string }>('playcoin-draw', { body: { name, style } });
  if (error || !data?.pictures?.length) throw new Error(error ? await readFunctionError(error, data) : data?.error || 'Could not draw right now');
  return { pictures: data.pictures, left: data.left ?? 0 };
}
export const playCoinMine = (symbol: string, taps: number) =>
  apiCall<{ me: SillyMe; accepted: number }>(pcPath(symbol, '/mine'), { method: 'POST', body: { taps }, requiresAuth: true });
export const playCoinUpgrade = (symbol: string, kind: SillyUpgradeKind, taps: number) =>
  apiCall<{ me: SillyMe }>(pcPath(symbol, '/upgrade'), { method: 'POST', body: { kind, taps }, requiresAuth: true });
export const playCoinSend = (symbol: string, body: { to: string; amount: number; note?: string; taps: number }) =>
  apiCall<{ me: SillyMe; transfer: SillyTransfer }>(pcPath(symbol, '/send'), { method: 'POST', body, requiresAuth: true });
