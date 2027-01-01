import { useMemo, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import type { Socket } from 'socket.io-client';
import { useKidsModeLock } from '@/hooks/use-kids-mode';

/** Someone who may be shown, with their picture. */
export type PlaceFace = { address: string; name: string; avatar: string | null };

export type GameLobby = {
  code: string;
  name: string;
  host: string;
  hostAddress: string;
  hostAvatar: string | null;
  players: number;
  max: number;
  /** Who is in, the host first. Missing from an older server. */
  faces?: PlaceFace[];
  /** Set when the room is a floor of Riftn HQ: the floor to walk into. */
  hqFloor?: string;
};

/** What a room is called, its picture and the way in. */
export function roomPlace({ code, hqFloor }: GameLobby) {
  return hqFloor
    ? { name: 'Riftn HQ', cover: '/hq/cover-v2.webp', href: `/build?hq=1&floor=${hqFloor}` }
    : { name: 'Chartopia', cover: '/arcade/chartopia-brand-v1.webp', href: `/arcade/trenchstar?lobby=${code}` };
}

const empty: GameLobby[] = [];
type Hall = { lobbies?: (GameLobby & { open: boolean })[] };
/** Where rooms come from: Chartopia's lobbies, and everyone who is in HQ. */
const halls = ['chartopia', 'hq'] as const;
let found: Partial<Record<typeof halls[number], GameLobby[]>> = {};
let current = empty;
/** Halls that have answered once, or could not be reached. */
const asked = new Set<string>();
const listeners = new Set<() => void>();
let sockets: Socket[] = [];
let stopWatching: (() => void) | undefined;
let generation = 0;

export function publicLobbies(hall?: Hall): GameLobby[] {
  if (!Array.isArray(hall?.lobbies)) return empty;
  return hall.lobbies.filter(room => room?.open === true && typeof room.hostAddress === 'string'
    && !!room.hostAddress && typeof room.host === 'string' && typeof room.name === 'string'
    && typeof room.code === 'string' && /^[A-Z0-9]{4,8}$/.test(room.code)
    && Number.isInteger(room.players) && Number.isInteger(room.max) && room.players > 0 && room.players <= room.max);
}

/** HQ lists each person who is inside, so every one of them is a way in. */
export const hqRooms = (hall?: Hall): GameLobby[] =>
  publicLobbies(hall).map(room => ({ ...room, code: `${room.code}-${room.hostAddress.toLowerCase()}`, hqFloor: room.code }));

function answered(name: typeof halls[number]) {
  if (asked.has(name)) return;
  asked.add(name);
  listeners.forEach(notify => notify());
}

function publish(from: typeof halls[number], rooms: GameLobby[]) {
  found = { ...found, [from]: rooms };
  const next = halls.flatMap(name => found[name] ?? empty);
  if (!next.length && !current.length) return;
  current = next;
  listeners.forEach(notify => notify());
}

// One read-only subscription per hall for all visible surfaces. Never enter a room.
function sync() {
  const version = ++generation;
  if (!listeners.size || document.hidden) {
    sockets.forEach(socket => socket.disconnect());
    sockets = [];
    halls.forEach(name => publish(name, empty));
    return;
  }
  if (sockets.length) return;
  void import('socket.io-client').then(({ io }) => {
    if (version !== generation) return;
    sockets = halls.map(name => {
      const client = io(`https://api.dehub.io/${name}`, { transports: ['websocket'] });
      const receive = (hall?: Hall) => {
        if (sockets.includes(client) && client.connected) publish(name, name === 'hq' ? hqRooms(hall) : publicLobbies(hall));
      };
      client.on('hall', receive);
      client.on('connect', () => {
        client.timeout(8000).emit('hall', { watch: true }, (error: unknown, hall: Hall) => {
          if (!error) receive(hall);
          answered(name);
        });
      });
      client.on('connect_error', () => answered(name));
      client.on('disconnect', () => { if (sockets.includes(client)) publish(name, empty); });
      return client;
    });
  }).catch(() => halls.forEach(answered));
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

const getLoading = () => asked.size < halls.length;
const never = () => false;

/** True until every hall has said who is in. Only while someone lists the rooms. */
export function useGameLobbiesLoading() {
  const kidsMode = useKidsModeLock();
  return useSyncExternalStore(kidsMode ? disabled : subscribe, kidsMode ? never : getLoading, never);
}

const nobody: ReadonlySet<string> = new Set();

/** Everyone the reader blocked or muted. Null until that is known: show nobody yet. */
export function useHiddenPeople(wanted: boolean): ReadonlySet<string> | null {
  const { isAuthenticated } = useAuth();
  const options = { enabled: isAuthenticated && wanted, staleTime: 300_000 };
  const blocks = useQuery({
    ...options, queryKey: ['block-list'],
    queryFn: async () => (await import('@/lib/api/dehub/blocks')).getBlockList(),
  });
  const mutes = useQuery({
    ...options, queryKey: ['mute-list'],
    queryFn: async () => (await import('@/lib/api/dehub/mutes')).getMuteList(),
  });
  return useMemo(() => {
    if (!options.enabled) return nobody;
    if (!blocks.data || !mutes.data) return null;
    return new Set([...blocks.data, ...mutes.data].map(person => person.address.toLowerCase()));
  }, [options.enabled, blocks.data, mutes.data]);
}

export const shown = (faces: PlaceFace[] | undefined, hidden: ReadonlySet<string>) =>
  (Array.isArray(faces) ? faces : []).filter(face => typeof face?.address === 'string' && !!face.address && !hidden.has(face.address.toLowerCase()));

export function useGameLobbies(enabled = true) {
  const kidsMode = useKidsModeLock();
  const show = enabled && !kidsMode;
  const rooms = useSyncExternalStore(show ? subscribe : disabled, show ? getSnapshot : getEmpty, getEmpty);
  const hidden = useHiddenPeople(rooms.length > 0);
  return useMemo(() => hidden
    ? rooms.filter(room => !hidden.has(room.hostAddress.toLowerCase())).map(room => room.faces ? { ...room, faces: shown(room.faces, hidden) } : room)
    : empty, [rooms, hidden]);
}
