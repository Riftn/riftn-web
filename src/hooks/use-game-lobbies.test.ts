import { expect, it, vi } from 'vitest';
import { publicLobbies } from './use-game-lobbies';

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
