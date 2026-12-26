import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';

const { mine, theirs, auth } = vi.hoisted(() => ({
  mine: vi.fn(), theirs: vi.fn(), auth: { isAuthenticated: true, walletAddress: '0xME' as string | null },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/api/dehub/blocks', () => ({ getBlockListPaginated: mine, getBlockedBy: theirs }));

import { useBlockedPeople } from './use-blocked-people';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

it('holds every page of both sides of a block', async () => {
  mine.mockImplementation(async (page: number) => ({ pages: 2, items: [{ address: `0xA${page}` }] }));
  theirs.mockResolvedValue({ pages: 1, items: [{ address: '0xB1' }] });
  const { result } = renderHook(() => useBlockedPeople(), { wrapper });
  expect(result.current.size).toBe(0);
  await waitFor(() => expect([...result.current]).toEqual(['0xa1', '0xa2', '0xb1']));
});

it('asks for nothing when signed out', () => {
  mine.mockClear();
  auth.isAuthenticated = false;
  const { result } = renderHook(() => useBlockedPeople(), { wrapper });
  expect(result.current.size).toBe(0);
  expect(mine).not.toHaveBeenCalled();
});
