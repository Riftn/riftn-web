import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ArcadeStreetPage from '@/pages/ArcadeStreetPage';

const game = (id: string) => ({ id, title: id, maker: {} });
const answer = vi.hoisted(() => ({ now: { places: [] as unknown[], pending: true } }));
vi.mock('@/components/app/arcade/arcade-places', () => ({ useArcadePlaces: () => answer.now }));
vi.mock('@/components/app/arcade/arcade-view', async (original) => ({ ...await original<object>(), can3D: () => true }));
vi.mock('@/components/app/arcade/ArcadeStreet', () => ({ default: ({ places }: { places: { id: string; soon?: boolean }[] }) => <p data-testid="street" data-soon={places.filter(({ soon }) => soon).map(({ id }) => id).join()}>{places.map(({ id }) => id).join()}</p> }));

const page = (more = '') => <MemoryRouter initialEntries={['/arcade/street?without=okey' + more]}><ArcadeStreetPage /></MemoryRouter>;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(window, { ReactNativeWebView: { postMessage: vi.fn() } });
});
afterEach(() => {
  vi.useRealTimers();
  delete (window as { ReactNativeWebView?: unknown }).ReactNativeWebView;
});

it('opens in the app without an answer about the games, and keeps the same games when one comes', () => {
  answer.now = { places: [game('faultline'), game('okey')], pending: true };
  const { rerender } = render(page());
  expect(screen.queryByTestId('street')).toBeNull();
  act(() => { vi.advanceTimersByTime(1600); });
  expect(screen.getByTestId('street').textContent).toBe('faultline');
  answer.now = { places: [game('faultline'), game('gratitude')], pending: false };
  rerender(page());
  expect(screen.getByTestId('street').textContent).toBe('faultline');
});

it('shows HQ only to an app that can open it', () => {
  answer.now = { places: [game('faultline'), game('hq')], pending: false };
  const { unmount } = render(page());
  expect(screen.getByTestId('street').textContent).toBe('faultline');
  unmount();
  render(page('&hq=1'));
  expect(screen.getByTestId('street').textContent).toBe('faultline,hq');
});

it('leaves out the games the app has no screen for', () => {
  answer.now = { places: [game('faultline'), game('smashed'), game('barca')], pending: false };
  render(page());
  expect(screen.getByTestId('street').textContent).toBe('faultline');
});

it('shows poker only to an app that says it has the tables', () => {
  answer.now = { places: [game('faultline'), game('poker')], pending: false };
  const { unmount } = render(page('&opens=smashed'));
  expect(screen.getByTestId('street').textContent).toBe('faultline');
  unmount();
  render(page('&opens=smashed,poker'));
  expect(screen.getByTestId('street').textContent).toBe('faultline,poker');
});

it('shows a newer game to an app that says it can open it', () => {
  answer.now = { places: [game('faultline'), game('smashed'), game('barca')], pending: false };
  render(page('&opens=smashed'));
  expect(screen.getByTestId('street').textContent).toBe('faultline,smashed');
});

it('says coming soon on a game that is open on the website only', () => {
  answer.now = { places: [game('last-chad-standing')], pending: false };
  const { unmount } = render(page());
  expect(screen.getByTestId('street').getAttribute('data-soon')).toBe('last-chad-standing');
  unmount();
  render(page('&opens=last-chad-standing'));
  expect(screen.getByTestId('street').getAttribute('data-soon')).toBe('');
});
