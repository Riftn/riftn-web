import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import ArcadeList from '@/components/app/arcade/ArcadeList';
import ArcadeStreet from '@/components/app/arcade/ArcadeStreet';
import { useArcadePlaces } from '@/components/app/arcade/arcade-places';
import type { StreetEvents } from '@/components/app/arcade/street/world';

vi.mock('@/lib/api/dehub/games', () => ({ getArcadeListings: async () => ({ hidden: [], editable: [] }), setArcadeListing: vi.fn() }));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountSummariesByUsernames: async () => [] }));
vi.mock('@/lib/builder/arcade', () => ({ fetchArcadeBuilds: async () => [] }));
vi.mock('@/hooks/use-wallet-profiles', () => ({ useWalletProfiles: () => ({}) }));
vi.mock('@/components/app/arcade/ArcadeLeaderboard', () => ({ ArcadeLeaderboard: () => null }));
let street: StreetEvents;
vi.mock('@/components/app/arcade/street/world', () => ({
  openStreet: (_host: unknown, _places: unknown, _start: number, _still: boolean, events: StreetEvents) => {
    street = events;
    events.at(0, false);
    events.ready({});
    return { enter: () => events.enter(0), close: vi.fn(), repaint: vi.fn(), hold: vi.fn() };
  },
}));

function Views({ id = 'frostline' }: { id?: string }) {
  const { places, pending } = useArcadePlaces(null);
  if (pending) return null;
  const games = places.filter(place => place.id === id);
  return <>
    <ArcadeList places={games} pending={false} failed={false} wallet={null} />
    <ArcadeStreet places={games} onList={vi.fn()} onHome={vi.fn()} onFailed={vi.fn()} />
  </>;
}

it('opens Frostline in a separate tab from the list and the street', async () => {
  const url = 'https://frostline-tatry.onrender.com/';
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  try {
    const { container } = render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><Views /></QueryClientProvider></MemoryRouter>);
    await waitFor(() => expect(document.querySelector('footer [aria-live]')).toBeTruthy());
    const link = container.querySelector('[data-game-card] a');
    expect(link?.getAttribute('href')).toBe(url);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    await waitFor(() => expect(street).toBeDefined());
    expect(document.querySelector('[data-street-play]')).toBeNull();
    act(() => street.at(0, true));
    fireEvent.click(document.querySelector('[data-street-play]')!);
    expect(open).toHaveBeenCalledWith(url, '_blank', 'noopener,noreferrer');
    act(() => street.at(0, false));
    expect(document.querySelector('[data-street-play]')).toBeNull();
  } finally {
    open.mockRestore();
  }
});

it('shows a game that is not open yet, with no way in', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  try {
    const { container } = render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><Views id="last-chad-standing" /></QueryClientProvider></MemoryRouter>);
    await waitFor(() => expect(document.querySelector('footer [aria-live]')).toBeTruthy());
    expect(container.querySelector('[data-game-card] img')?.getAttribute('src')).toBe('/arcade/last-chad-standing-2.webp');
    expect(container.querySelector('[data-game-card] a:not([href*="riftn"])')).toBeNull();
    act(() => street.at(0, true));
    const play = document.querySelector<HTMLButtonElement>('[data-street-play]')!;
    expect(play.textContent).toBe('Coming soon');
    expect(play.disabled).toBe(true);
    fireEvent.click(play);
    expect(open).not.toHaveBeenCalled();
  } finally {
    open.mockRestore();
  }
});

it('leads into HQ from the list and the street', async () => {
  const { container } = render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><Views id="hq" /></QueryClientProvider></MemoryRouter>);
  await waitFor(() => expect(document.querySelector('footer [aria-live]')).toBeTruthy());
  expect(container.querySelector('[data-game-card] a')?.getAttribute('href')).toBe('/build?hq=1');
  act(() => street.at(0, true));
  expect(document.querySelector('[data-street-play]')?.textContent).toBe('Enter HQ');
});
