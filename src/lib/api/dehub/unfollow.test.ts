import { expect, it, vi } from 'vitest';

const apiCall = vi.hoisted(() => vi.fn().mockResolvedValue({ result: true, wasPending: false, followsYou: true }));
vi.mock('./core', () => ({ apiCall, getAuthToken: () => 'token' }));
vi.mock('@/lib/follow-graph', () => ({ signFollow: vi.fn() }));

it('asks to unfollow with the word the server reads', async () => {
  const { unfollowUser } = await import('./social');
  await unfollowUser('0xABC');
  expect(apiCall.mock.calls[0][1].body).toEqual({ following: '0xabc', unFollowing: 'true' });
});
