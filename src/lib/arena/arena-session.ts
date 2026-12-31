/**
 * The host half of the arcade's online play (the Riftoff shooter, Street
 * Slayer co-op).
 *
 * The game runs in a sandboxed frame with no origin of its own, so it cannot
 * hold a session or open a socket the API would answer. This page does both:
 * it signs the socket in as the player, takes a seat in a room, and then
 * carries the room's messages to the frame and the frame's back, each through
 * a fixed list of names. The player's token never enters the frame.
 *
 * The socket client is loaded on demand, so a visit to the arcade that stays
 * solo never downloads it.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { DEHUB_API_BASE } from '@/lib/api/dehub/core';
import { getAuthToken } from '@/lib/api/dehub';
import { gameVoice, type VoiceRoster, type VoiceVolumes } from '@/lib/game-voice/game-voice';

export type ArenaChoice = { mode: 'quick' } | { mode: 'private'; code?: string };

export interface ArenaRoomInfo {
  code: string;
  private: boolean;
  seed: number;
  players: number;
  max: number;
}

export type ArenaStatus = 'idle' | 'connecting' | 'seated' | 'error';

/**
 * One online game's wiring: the socket it talks to, the names its frame and
 * this page sign their messages with, and which messages may pass each way.
 */
export interface OnlineLink {
  namespace: string;
  gameSource: string;
  hostSource: string;
  /** What the room may say to the game. */
  toGame: readonly string[];
  /** What the game may say to the room. */
  toRoom: ReadonlySet<string>;
}

/** Riftoff: free for all, up to 8. */
export const ARENA_LINK: OnlineLink = {
  namespace: '/arena',
  gameSource: 'war-game',
  hostSource: 'war-host',
  toGame: ['welcome', 'snap', 'join', 'left', 'fire', 'dmg', 'kill', 'spawn', 'end', 'start', 'closed'],
  toRoom: new Set(['ready', 's', 'fire', 'hit', 'self']),
};

/** Street Slayer: two players walk the street together. */
export const BRAWL_LINK: OnlineLink = {
  namespace: '/brawl',
  gameSource: 'street-slayer',
  hostSource: 'street-slayer-host',
  toGame: ['welcome', 'join', 'left', 'hi', 'in', 's', 'ev', 'closed'],
  toRoom: new Set(['ready', 'hi', 'in', 's', 'ev']),
};

export function onlineLink(kind: 'arena' | 'coop' | undefined): OnlineLink {
  return kind === 'coop' ? BRAWL_LINK : ARENA_LINK;
}

export function cleanRoomCode(input: string | null | undefined): string | null {
  const code = String(input ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(code) ? code : null;
}

export function arenaInviteLink(slug: string, code: string): string {
  return `https://riftn.com/arcade/${slug}?room=${encodeURIComponent(code)}`;
}

export function useArenaSession(
  frameRef: RefObject<HTMLIFrameElement | null>,
  choice: ArenaChoice | null,
  link: OnlineLink = ARENA_LINK,
) {
  const [room, setRoom] = useState<ArenaRoomInfo | null>(null);
  const [status, setStatus] = useState<ArenaStatus>('idle');
  const [error, setError] = useState('');
  const mode = choice?.mode ?? null;
  const code = choice?.mode === 'private' ? choice.code ?? '' : '';
  // The seat is asked for once per choice; a reconnect must not ask again and
  // land the player in a different room from the one their game was built for.
  const seated = useRef(false);

  useEffect(() => {
    if (!mode) {
      setRoom(null);
      setStatus('idle');
      setError('');
      return;
    }
    let cancelled = false;
    let socket: import('socket.io-client').Socket | null = null;
    let seat: ArenaRoomInfo | null = null;
    let gameReady = false;
    seated.current = false;
    setStatus('connecting');
    setError('');

    const toGame = (ev: string, data: unknown) => {
      frameRef.current?.contentWindow?.postMessage({ source: link.hostSource, type: 'net', ev, data }, '*');
    };

    const onFrameMessage = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow) return;
      const m = e.data as { source?: string; type?: string; ev?: string; data?: unknown } | null;
      if (!m || m.source !== link.gameSource || m.type !== 'net' || typeof m.ev !== 'string') return;
      if (!link.toRoom.has(m.ev)) return;
      if (m.ev === 'ready') gameReady = true;
      socket?.emit(m.ev, m.data);
    };
    window.addEventListener('message', onFrameMessage);

    import('socket.io-client')
      .then(({ io }) => {
        if (cancelled) return;
        const token = getAuthToken();
        if (!token) {
          setStatus('error');
          setError('signin');
          return;
        }
        socket = io(`${DEHUB_API_BASE}${link.namespace}`, {
          // Read at every handshake: logins rotate, and a reconnect must not
          // offer the token this socket was built with.
          auth: (cb) => cb({ token: getAuthToken() || token }),
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: 8,
          reconnectionDelay: 1000,
          timeout: 20000,
        });
        socket.on('connect', () => {
          // The line dropped mid-match, which a phone does every time it
          // changes network. The game is standing in a level built for that
          // room, so ask for the same one back rather than a new seat.
          if (seat) socket?.emit('join', { mode: 'rejoin', code: seat.code, seed: seat.seed });
          else socket?.emit('join', { mode, code: code || undefined });
        });
        socket.on('room', (info: ArenaRoomInfo) => {
          if (cancelled) return;
          const back = seat !== null;
          seat = info;
          seated.current = true;
          setRoom((prev) => (prev && prev.code === info.code && prev.seed === info.seed ? prev : info));
          setStatus('seated');
          // The game announced itself to the old connection; repeat it so the
          // room sends the standings again.
          if (back && gameReady) socket?.emit('ready');
        });
        socket.on('arena:error', (e: { code?: string; msg?: string }) => {
          if (cancelled) return;
          if (seat) {
            toGame('closed', { reason: 'Leave and rejoin to get back in' });
            return;
          }
          setStatus('error');
          setError(e?.code === 'UNAUTHENTICATED' ? 'signin' : e?.code === 'FULL' ? 'full' : 'failed');
        });
        socket.on('connect_error', () => {
          if (cancelled || seat) return;
          setStatus('error');
          setError('failed');
        });
        socket.io.on('reconnect_failed', () => {
          if (seat) toGame('closed', { reason: 'Leave and rejoin to get back in' });
        });
        for (const ev of link.toGame) socket.on(ev, (data: unknown) => toGame(ev, data));
        // Voice is this page's business, not the game's: who is in the room and
        // how loud each of them is for this player (lib/game-voice).
        socket.on('voice', (data: VoiceRoster) => gameVoice.roster(data));
        socket.on('vol', (data: VoiceVolumes) => gameVoice.volumes(data));
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('error');
        setError('failed');
      });

    return () => {
      cancelled = true;
      window.removeEventListener('message', onFrameMessage);
      socket?.emit('leave');
      socket?.disconnect();
      seated.current = false;
      gameVoice.roster(null);
    };
  }, [mode, code, frameRef, link]);

  return { room, status, error };
}

export interface ArenaBoardRow {
  rank: number | null;
  address?: string;
  username: string | null;
  name: string;
  avatarImageUrl: string | null;
  kills: number;
  deaths: number;
  wins: number;
  matches: number;
  bestStreak: number;
}

export interface ArenaBoard {
  top: ArenaBoardRow[];
  me: ArenaBoardRow | null;
  online: { players: number; rooms: number; max: number };
}

export async function fetchArenaBoard(signal?: AbortSignal): Promise<ArenaBoard> {
  const token = getAuthToken();
  const res = await fetch(`${DEHUB_API_BASE}/api/games/arena/leaderboard`, {
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new Error(`arena board ${res.status}`);
  return res.json();
}
