import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

const searchUsers = vi.fn();
vi.mock('@/lib/api/dehub/users', () => ({ searchUsers: (params: unknown) => searchUsers(params) }));

import { useMemberNameSearch } from '@/hooks/use-member-name-search';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const ADA = '0xAAAA000000000000000000000000000000000001';
const NOOR = '0xBBBB000000000000000000000000000000000002';

beforeEach(() => searchUsers.mockReset());

it('finds a member by the name their row handed up, whatever the case of the account', async () => {
  searchUsers.mockResolvedValue({ data: [] });
  const { result, rerender } = renderHook(({ q }) => useMemberNameSearch(q), { wrapper, initialProps: { q: '' } });
  expect(result.current.matches(NOOR)).toBe(true);
  act(() => result.current.index(ADA, 'ada @ada'));
  rerender({ q: '@Ada' });
  expect(result.current.matches(ADA.toLowerCase())).toBe(true);
  expect(result.current.matches(NOOR)).toBe(false);
});

it('finds a member whose row is not drawn yet through the people search', async () => {
  searchUsers.mockResolvedValue({ data: [{ address: NOOR.toLowerCase() }] });
  const { result, rerender } = renderHook(({ q }) => useMemberNameSearch(q), { wrapper, initialProps: { q: '' } });
  rerender({ q: 'noor' });
  expect(result.current.searching).toBe(true);
  await waitFor(() => expect(result.current.matches(NOOR)).toBe(true));
  expect(result.current.searching).toBe(false);
  expect(result.current.matches(ADA)).toBe(false);
  expect(searchUsers).toHaveBeenCalledWith({ q: 'noor', limit: 50 });
});
