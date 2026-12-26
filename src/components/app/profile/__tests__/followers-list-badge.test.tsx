import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/contexts/AuthContext', async (load) => ({ ...(await load<object>()), useAuth: () => ({ walletAddress: null, isAuthenticated: false }) }));
vi.mock('@/components/app/BadgedName', () => ({
  BadgedName: ({ children, badgeBalance, badgeLock }: { children: React.ReactNode; badgeBalance?: number; badgeLock?: { tier: string } | null }) =>
    <span data-testid="name">{`${children}|${badgeBalance}|${badgeLock?.tier ?? 'none'}`}</span>,
}));
const lock = { tier: 'Crocodile', requirement: 900 };
vi.mock('@/lib/api/dehub', async (load) => ({
  ...(await load<object>()),
  getNetworkCounts: vi.fn().mockResolvedValue({ friends: 0, following: 0, followers: 2 }),
  getFollowList: vi.fn(async () => ({
    items: [
      { address: '0xa', username: 'ana', displayName: 'Ana', badgeBalance: 1000, badgeLock: lock },
      { address: '0xb', username: 'ben', displayName: 'Ben', badgeBalance: 1000, badgeLock: lock, hideBadgeAndBalance: true },
    ],
    pagination: { page: 1, limit: 30, totalCount: 2, totalPages: 1, hasMore: false },
  })),
}));

import { FollowersListDrawer } from '@/components/app/profile/FollowersListDrawer';

afterEach(cleanup);

it('passes the locked tier to the badge, and nothing for people who hide it', async () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
  Element.prototype.scrollTo = vi.fn() as never;
  render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter>
      <FollowersListDrawer inline open onOpenChange={() => {}} profileAddress="0xc" listType="followers" />
    </MemoryRouter></QueryClientProvider>,
  );
  const names = await screen.findAllByTestId('name');
  expect(names.map((n) => n.textContent)).toEqual(['Ana|1000|Crocodile', 'Ben|0|none']);
});
