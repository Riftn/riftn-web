import { expect, it, vi } from 'vitest';
import { hqRooms, publicLobbies, roomPlace, shown } from './use-game-lobbies';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock('./use-kids-mode', () => ({ useKidsModeLock: () => false }));

it('only shows occupied public rooms with a host account and a valid invite', () => {
  const room = { code: 'ABCDE', name: 'Floor', open: true, host: '@kai', hostAvatar: null, hostAddress: 'kai', players: 1, max: 16 };
  expect(publicLobbies({ lobbies: [
    room, { ...room, open: false }, { ...room, hostAddress: '' },
    { ...room, code: 'BAD&CODE' }, { ...room, players: 0 }, { ...room, players: 17 },
  ] })).toEqual([room]);
  expect(publicLobbies()).toEqual([]);
});

it('lists each person in HQ as their own way in, all to the same floor', () => {
  const room = { code: 'ABCDEF', name: 'Open floor', open: true, host: '@kai', hostAvatar: null, hostAddress: '0xKai', players: 3, max: 16 };
  const rooms = hqRooms({ lobbies: [room, { ...room, host: '@mira', hostAddress: '0xMira' }] });
  expect(rooms.map(({ code }) => code)).toEqual(['ABCDEF-0xkai', 'ABCDEF-0xmira']);
  expect(roomPlace(rooms[1])).toMatchObject({ name: 'Riftn HQ', href: '/build?hq=1&floor=ABCDEF' });
  expect(roomPlace(room).href).toBe('/arcade/trenchstar?lobby=ABCDEF');
});

it('leaves blocked people out of the faces', () => {
  const faces = [{ address: '0xKai', name: '@kai', avatar: null }, { address: '0xMira', name: '@mira', avatar: null }];
  expect(shown(faces, new Set(['0xkai']))).toEqual([faces[1]]);
  expect(shown(undefined, new Set())).toEqual([]);
});
