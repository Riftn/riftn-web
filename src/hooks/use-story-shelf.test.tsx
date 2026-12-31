import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { useStoryShelf } from './use-story-shelf';

const getStoryShelf = vi.hoisted(() => vi.fn(async (_hosts: string) => ({ shelf: [], liveHosts: [] })));
vi.mock('@/lib/api/dehub/stories', () => ({ getStoryShelf }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: null, isAuthenticated: false }) }));
afterEach(() => vi.useRealTimers());

it('asks once for hosts that arrive in a burst, and does not wait forever on a slow list', async () => {
  vi.useFakeTimers();
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter><QueryClientProvider client={client}>{children}</QueryClientProvider></MemoryRouter>
  );
  const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const { rerender, unmount } = renderHook(({ hosts, loading }) => useStoryShelf(hosts, false, true, loading), {
    wrapper, initialProps: { hosts: '', loading: true },
  });
  await tick(10);
  rerender({ hosts: 'a', loading: true });
  await tick(200);
  rerender({ hosts: 'a,b', loading: true });
  await tick(200);
  rerender({ hosts: 'a,b,c', loading: false });
  await tick(100);
  expect(getStoryShelf.mock.calls.map(call => call[0])).toEqual(['', 'a,b,c']);
  rerender({ hosts: 'a,b,c,d', loading: true });
  await tick(900);
  expect(getStoryShelf).toHaveBeenLastCalledWith('a,b,c,d', false);
  unmount();
});
