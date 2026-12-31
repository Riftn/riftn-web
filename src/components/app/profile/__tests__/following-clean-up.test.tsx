import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getFollowList: vi.fn(), getNetworkCounts: vi.fn(), unfollowUsersBatch: vi.fn() }));
vi.mock('@/lib/api/dehub', () => api);
vi.mock('@/hooks/use-reauth-handler', () => ({ useReauthHandler: () => ({ handleApiError: vi.fn() }) }));
vi.mock('@/hooks/use-follow', () => ({ markUnfollowedFor: vi.fn() }));

import { useFollowingCleanUp } from '../FollowingCleanUp';
import type { PeopleView } from '@/hooks/use-network-people';

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const inactive: PeopleView = { tab: 'following', sort: 'recent', search: '', filter: 'inactive' };
const people = Array.from({ length: 70 }, (_, i) => ({ address: `0xA${i}` }));

describe('cleaning up who you follow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getFollowList.mockImplementation((_: string, __: string, o: { page: number }) => Promise.resolve({
      items: o.page === 1 ? people.slice(0, 40) : people.slice(40), pagination: { hasMore: o.page === 1 },
    }));
  });

  it('selects everyone behind the filter, unfollows in small groups and keeps who failed', async () => {
    api.unfollowUsersBatch.mockResolvedValueOnce({ failed: ['0xa3'] }).mockResolvedValue({ failed: [] });
    const { result } = renderHook(() => useFollowingCleanUp('0xme', '0xme', inactive, true), { wrapper });
    await act(() => result.current.selectAll());
    expect(result.current.picked.size).toBe(70);
    await act(() => result.current.unfollow());
    expect(api.unfollowUsersBatch.mock.calls.map(c => c[0].length)).toEqual([50, 20]);
    expect([...result.current.picked]).toEqual(['0xa3']);
    expect(result.current.progress).toBeNull();
  });

  it('waits and goes on when the server says it is busy', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    api.unfollowUsersBatch.mockRejectedValueOnce(Object.assign(new Error('busy'), { httpStatus: 429 })).mockResolvedValue({ failed: [] });
    const { result } = renderHook(() => useFollowingCleanUp('0xme', '0xme', inactive, true), { wrapper });
    await act(() => result.current.selectAll());
    await act(async () => { const run = result.current.unfollow(); await vi.advanceTimersByTimeAsync(5_000); await run; });
    expect(api.unfollowUsersBatch).toHaveBeenCalledTimes(3);
    expect(result.current.picked.size).toBe(0);
    vi.useRealTimers();
  });

  it('forgets who was picked when the filter changes', async () => {
    const { result, rerender } = renderHook(({ view }) => useFollowingCleanUp('0xme', '0xme', view, true), { wrapper, initialProps: { view: inactive } });
    act(() => result.current.toggle({ address: '0xA1' }));
    expect(result.current.picked.size).toBe(1);
    rerender({ view: { ...inactive, filter: 'notFollowingBack' } });
    await waitFor(() => expect(result.current.picked.size).toBe(0));
  });
});
