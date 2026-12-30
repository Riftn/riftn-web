import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import { ProfileFeedOriginContext } from '@/lib/profile-feed-origin';
import { PostFollowIcon } from './PostFollowIcon';

const api = vi.hoisted(() => ({ getFollowStatusBatch: vi.fn(), followUser: vi.fn(), unfollowUser: vi.fn() }));
vi.mock('@/lib/api/dehub', () => ({ ...api, AuthenticationError: class extends Error {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xme' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, o: { name: string }) => 'Follow ' + o.name }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const show = (creatorId: string, profile = false) => render(
  <QueryClientProvider client={new QueryClient()}>
    <ProfileFeedOriginContext.Provider value={profile ? { current: null } : null}>
      <PostFollowIcon creatorId={creatorId} name="Ann" rowGap={4} beforeDots />
    </ProfileFeedOriginContext.Provider>
  </QueryClientProvider>,
);
const state = (isFollowing: boolean, isFollowRequestPending = false) =>
  api.getFollowStatusBatch.mockImplementation(async (list: string[]) => Object.fromEntries(list.map(a => [a, { isFollowing, isFollowRequestPending }])));
beforeEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

it('offers Follow on a stranger, ticks on a tap and goes away', async () => {
  state(false);
  api.followUser.mockResolvedValue({ status: 'following' });
  const view = show('0xstranger');
  const button = await view.findByRole('button', { name: 'Follow Ann' });
  vi.useFakeTimers();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(api.followUser).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(900); });
  expect(view.queryByRole('button')).not.toBeNull();
  for (let i = 0; i < 2; i++) await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(view.queryByRole('button')).toBeNull();
});

it.each([['someone you follow', true, false], ['a request already sent', false, true]])('shows nothing for %s', async (_, following, pending) => {
  state(following, pending);
  const view = show('0xknown' + following);
  await waitFor(() => expect(api.getFollowStatusBatch).toHaveBeenCalled());
  await act(async () => { await new Promise(done => setTimeout(done, 20)); });
  expect(view.queryByRole('button')).toBeNull();
});

it('stays off your own posts and off profiles', async () => {
  state(false);
  expect(show('0xME').container.innerHTML).toBe('');
  expect(show('0xother', true).container.innerHTML).toBe('');
  expect(api.getFollowStatusBatch).not.toHaveBeenCalled();
});
