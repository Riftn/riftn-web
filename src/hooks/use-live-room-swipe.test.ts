import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { loadPostData } from '@/lib/post-warm';
import { useLiveRoomSwipe } from './use-live-room-swipe';

const { navigate, getNFTInfo } = vi.hoisted(() => ({
  navigate: vi.fn(),
  getNFTInfo: vi.fn(async (tokenId: string) => ({ tokenId })),
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate, useLocation: () => ({}) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({}) }));
vi.mock('@/lib/api/dehub', () => ({ getNFTInfo, getBlockList: vi.fn() }));
vi.mock('@/lib/api/dehub/core', () => ({ getAuthToken: () => null }));
vi.mock('@/hooks/use-dehub-feed', () => ({
  useDeHubLive: () => ({ data: { pages: [{ data: [
    { _id: 'a'.repeat(24), status: 'live', playbackId: 'first', tokenId: 1 },
    { _id: 'b'.repeat(24), status: 'live', playbackId: 'locked', tokenId: 2, isLocked: true },
    { _id: 'c'.repeat(24), status: 'live', playbackId: 'next', tokenId: 3 },
  ] }] } }),
}));

it('starts only the selected public post before navigation and hands it off once', async () => {
  const { result } = renderHook(() => useLiveRoomSwipe(true, 'a'.repeat(24), false));
  expect(result.current.switchRoom(-1, false)).toBe('edge');
  expect(getNFTInfo).not.toHaveBeenCalled();
  expect(result.current.switchRoom(1, true)).toBe('moved');
  expect(getNFTInfo).toHaveBeenCalledWith('3');
  expect(getNFTInfo.mock.invocationCallOrder[0]).toBeLessThan(navigate.mock.invocationCallOrder[0]);
  expect(navigate).toHaveBeenCalledWith('/app/post/' + 'c'.repeat(24), expect.objectContaining({ replace: true }));
  expect(await loadPostData('3')).toEqual({ tokenId: '3' });
  expect(getNFTInfo).toHaveBeenCalledTimes(1);
});
