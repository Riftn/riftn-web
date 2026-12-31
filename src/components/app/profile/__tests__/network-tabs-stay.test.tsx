import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/contexts/AuthContext', async (load) => ({ ...(await load<object>()), useAuth: () => ({ walletAddress: '0xme', isAuthenticated: true }) }));
vi.mock('@/components/app/BadgedName', () => ({ BadgedName: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
const ask = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/dehub', async (load) => ({
  ...(await load<object>()),
  getNetworkCounts: vi.fn().mockResolvedValue({ friends: 1, following: 2, followers: 3 }),
  getFollowList: ask,
}));

import { FollowersListDrawer } from '@/components/app/profile/FollowersListDrawer';
import { writeGroups } from '@/lib/follow-groups';

const answer = (names: string[]) => ({
  items: names.map(n => ({ address: `0x${n}`, username: n, displayName: n })),
  pagination: { page: 1, limit: 30, totalCount: names.length, totalPages: 1, hasMore: false },
});

const panel = (client: QueryClient, open = true) => (
  <QueryClientProvider client={client}><MemoryRouter>
    <FollowersListDrawer inline open={open} onOpenChange={() => {}} profileAddress="0xME" listType="following" />
  </MemoryRouter></QueryClientProvider>
);
const pick = (name: string) => fireEvent.click(screen.getAllByText(name)[0].closest('button')!);

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  Element.prototype.scrollTo = vi.fn() as never;
  ask.mockReset();
  ask.mockImplementation(async (_address: string, type: string, options: { only?: string[] }) =>
    answer(options.only ? options.only.map(a => a.slice(2)) : [`${type}-one`]));
  writeGroups([{ id: 'g1', name: 'Artists', members: ['0xana', '0xben'] }]);
});
afterEach(cleanup);

it('shows a tab seen before at once, on the same rows, without asking again', async () => {
  render(panel(new QueryClient()));
  const row = await screen.findByText('following-one');
  await waitFor(() => expect(ask.mock.calls.some(c => c[1] === 'followers')).toBe(true));
  await act(async () => {});
  const asked = ask.mock.calls.length;

  pick('Followers');
  expect(screen.getByText('followers-one')).toBeTruthy();
  pick('Following');
  expect(screen.getByText('following-one')).toBe(row);
  expect(row.closest('[data-network-pane]')?.getAttribute('data-network-pane')).toBe('on');
  expect(ask.mock.calls.length).toBe(asked);
});

it('keeps the Lists tab drawn, and a list keeps its rows when someone leaves it', async () => {
  render(panel(new QueryClient()));
  await screen.findByText('following-one');
  pick('Lists');
  const list = screen.getByText('Artists');
  await waitFor(() => expect(ask.mock.calls.some(c => c[2].only)).toBe(true));
  await act(async () => {});
  const asked = ask.mock.calls.length;

  pick('Followers');
  pick('Lists');
  expect(screen.getByText('Artists')).toBe(list);

  fireEvent.click(list.closest('button')!);
  const ana = screen.getByText('ana');
  act(() => writeGroups([{ id: 'g1', name: 'Artists', members: ['0xana'] }]));
  expect(screen.getByText('ana')).toBe(ana);
  expect(screen.queryByText('ben')).toBeNull();
  expect(ask.mock.calls.length).toBe(asked);
});

it('asks for someone added to the list you have open, with the others still there', async () => {
  render(panel(new QueryClient()));
  await screen.findByText('following-one');
  pick('Lists');
  await waitFor(() => expect(ask.mock.calls.some(c => c[2].only)).toBe(true));
  await act(async () => {});
  fireEvent.click(screen.getByText('Artists').closest('button')!);
  const ana = screen.getByText('ana');
  act(() => writeGroups([{ id: 'g1', name: 'Artists', members: ['0xana', '0xben', '0xcat'] }]));
  expect(screen.getByText('ana')).toBe(ana);
  expect(await screen.findByText('cat')).toBeTruthy();
});

it('says a hidden list is hidden, not that it broke', async () => {
  ask.mockRejectedValue(new Error('This user has hidden this list'));
  render(panel(new QueryClient()));
  expect(await screen.findByText(/hidden their followers/)).toBeTruthy();
  expect(screen.queryByText('Retry')).toBeNull();
});
