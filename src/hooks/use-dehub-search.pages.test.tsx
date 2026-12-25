import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

const universalSearch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/dehub', () => ({ universalSearch, logSearchAnalytics: vi.fn() }));

import { searchPage } from '@/lib/search-results';
import { useDeHubSearch } from './use-dehub-search';

const peoplePage = (n: number) => searchPage(n, 60);
const setup = (options: Partial<Parameters<typeof useDeHubSearch>[0]>, client = new QueryClient()) => renderHook(
  () => useDeHubSearch({ query: 'riftn', type: 'accounts', ...options }),
  { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> },
);
const asked = () => universalSearch.mock.calls.map(([params]) => params.page * params.unit);

beforeEach(() => {
  universalSearch.mockReset();
  universalSearch.mockImplementation(async () => ({ accounts: [], videos: [], livestreams: [], has_more: true }));
});

it('asks for more rows at a time further down, without a gap', async () => {
  const { result } = setup({ pageOf: peoplePage });
  await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
  for (let page = 2; page <= 4; page += 1) {
    await act(async () => { await result.current.fetchNextPage(); });
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(page));
  }
  expect(asked()).toEqual([0, 15, 30, 60]);
});

it('does not go on from the smaller first page of another list', async () => {
  const client = new QueryClient();
  const row = setup({ limit: 10 }, client);
  await waitFor(() => expect(row.result.current.isSuccess).toBe(true));
  const tab = setup({ pageOf: peoplePage }, client);
  await waitFor(() => expect(tab.result.current.hasNextPage).toBe(true));
  await waitFor(() => expect(universalSearch).toHaveBeenCalledTimes(2));
  expect(universalSearch.mock.calls[1][0]).toMatchObject({ page: 0, unit: 15 });
});
