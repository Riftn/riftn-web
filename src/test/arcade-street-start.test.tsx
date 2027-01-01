import { existsSync } from 'node:fs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { STREET_FRONT } from '@/build/page-list';
import { racePosters } from '@/build/arcade-posters.mjs';
import { useArcadePlaces } from '@/components/app/arcade/arcade-places';
import { smallArt } from '@/components/app/arcade/arcade-view';

vi.mock('@/lib/api/dehub/games', () => ({ getArcadeListings: async () => ({ hidden: [], editable: [] }), setArcadeListing: vi.fn() }));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountSummariesByUsernames: async () => [] }));

async function street() {
  const { result } = renderHook(() => useArcadePlaces(null), { wrapper: ({ children }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider> });
  await waitFor(() => expect(result.current.pending).toBe(false));
  return result.current.places;
}

it('asks early for the pictures the street waits for', async () => {
  expect((await street()).slice(0, 4).map(({ art }) => smallArt(art))).toEqual(STREET_FRONT);
});

it('stands Riftn originals at the entrance and the square at the end of the road', async () => {
  const games = await street(), road = games.slice(0, -1), originals = road.filter(({ original }) => original).length;
  expect(games.slice(0, 2).map(({ id }) => id)).toEqual(['last-chad-standing', 'smashed']);
  expect(road.slice(0, originals).every(({ original }) => original)).toBe(true);
  expect(games.at(-1)?.id).toBe('square');
});

it('has a phone-sized copy (640 px wide) of every picture that lies with the games', async () => {
  const covers = await racePosters('public/arcade/smashed-action.png');
  for (const { art } of await street()) {
    const small = smallArt(art);
    if (art === '/arcade/smashed-race.webp') {
      expect(small).toBe('/arcade/smashed-race.w640.webp');
      const cover = covers.get(small);
      expect(cover?.toString('ascii', 8, 12)).toBe('WEBP');
      expect(cover).toBe(covers.get('/arcade/smashed.w640.webp'));
      continue;
    }
    if (small) expect(existsSync(`public${small}`), small).toBe(true);
  }
});

it('lists Frostline with its creator and keeps the existing games internal', async () => {
  const games = await street();
  expect(games.filter(game => game.external)).toEqual([expect.objectContaining({
    id: 'frostline', href: 'https://frostline-tatry.onrender.com/', art: '/arcade/frostline.jpg',
    maker: expect.objectContaining({ username: 'mimiking' }),
  })]);
});

it('says on every machine how it is played, in one order', async () => {
  const games = (await street()).filter(({ end }) => !end);
  const order = ['Single player', 'Multiplayer', 'Online'];
  for (const { id, ways } of games) {
    const said = ways.map(([, words]) => words);
    expect(said, id).toEqual(order.filter((one) => said.includes(one)));
    expect(said.length, id).toBeGreaterThan(0);
  }
  expect(games.find(({ id }) => id === 'frostline')?.ways).toEqual([['single', 'Single player'], ['multi', 'Multiplayer']]);
});
