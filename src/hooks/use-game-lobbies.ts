import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import type { Socket } from 'socket.io-client';
import { useKidsModeLock } from '@/hooks/use-kids-mode';

export type GameLobby = {
  code: string;
  name: string;
  host: string;
  hostAddress: string;
  hostAvatar: string | null;
  players: number;
  max: number;
};

const empty: GameLobby[] = [];
let current = empty;
const listeners = new Set<() => void>();
let socket: Socket | undefined;
let stopWatching: (() => void) | undefined;
let generation = 0;

export function publicLobbies(hall?: { lobbies?: (GameLobby & { open: boolean })[] }): GameLobby[] {
  if (!Array.isArray(hall?.lobbies)) return empty;
  return hall.lobbies.filter(room => room?.open === true && typeof room.hostAddress === 'string'
    && !!room.hostAddress && typeof room.host === 'string' && typeof room.name === 'string'
    && typeof room.code === 'string' && /^[A-Z0-9]{4,8}$/.test(room.code)
    && Number.isInteger(room.players) && Number.isInteger(room.max) && room.players > 0 && room.players <= room.max);
}

function publish(next: GameLobby[]) {
  if (!next.length && !current.length) return;
  current = next;
  listeners.forEach(notify => notify());
}

// One read-only hall subscription for all visible surfaces. Never enter a room.
function sync() {
  const version = ++generation;
  if (!listeners.size || document.hidden) {
    socket?.disconnect();
    socket = undefined;
    publish(empty);
    return;
  }
  if (socket) return;
  void import('socket.io-client').then(({ io }) => {
    if (version !== generation) return;
    const client = io('https://api.dehub.io/chartopia', { transports: ['websocket'] });
    socket = client;
    const receive = (hall: Parameters<typeof publicLobbies>[0]) => {
      if (client === socket && client.connected) publish(publicLobbies(hall));
    };
    client.on('hall', receive);
    client.on('connect', () => {
      client.timeout(8000).emit('hall', { watch: true }, (error: unknown, hall: Parameters<typeof receive>[0]) => {
        if (!error) receive(hall);
      });
    });
    client.on('disconnect', () => { if (client === socket) publish(empty); });
  }).catch(() => publish(empty));
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    document.addEventListener('visibilitychange', sync);
    stopWatching = () => document.removeEventListener('visibilitychange', sync);
    sync();
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      stopWatching?.();
      sync();
    }
  };
}

const disabled = () => () => {};
const getSnapshot = () => current;
const getEmpty = () => empty;

export function useGameLobbies(enabled = true) {
  const kidsMode = useKidsModeLock();
  const show = enabled && !kidsMode;
  const rooms = useSyncExternalStore(show ? subscribe : disabled, show ? getSnapshot : getEmpty, getEmpty);
  const { isAuthenticated } = useAuth();
  const options = { enabled: isAuthenticated && rooms.length > 0, staleTime: 300_000 };
  const blocks = useQuery({
    ...options, queryKey: ['block-list'],
    queryFn: async () => (await import('@/lib/api/dehub/blocks')).getBlockList(),
  });
  const mutes = useQuery({
    ...options, queryKey: ['mute-list'],
    queryFn: async () => (await import('@/lib/api/dehub/mutes')).getMuteList(),
  });
  if (!options.enabled) return rooms;
  if (!blocks.data || !mutes.data) return empty;
  const hidden = new Set([...blocks.data, ...mutes.data].map(person => person.address.toLowerCase()));
  return rooms.filter(room => !hidden.has(room.hostAddress.toLowerCase()));
}
