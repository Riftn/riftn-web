import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveStream } from '@/types/feed.types';

const { getNFTInfo } = vi.hoisted(() => ({ getNFTInfo: vi.fn() }));
vi.mock('@/lib/api/dehub', () => ({ getNFTInfo }));
import { useLivePostEngagement } from './use-live-post-engagement';

const stream = { id: '6b29b79557d5ff9b38aa11bc', tokenId: '10934', isLive: false, likeCount: 0 } as LiveStream;
const wrap = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

describe('useLivePostEngagement', () => {
  beforeEach(() => getNFTInfo.mockReset());

  it("shows the post's likes and reactions, not the stream's zero", async () => {
    getNFTInfo.mockResolvedValue({ totalVotes: { for: 43 }, reactionCounts: { like: 15, love: 28 }, commentCount: 0, liveChatCount: 2 });
    const { result } = renderHook(() => useLivePostEngagement(stream, true), { wrapper: wrap() });
    await waitFor(() => expect(result.current.likeCount).toBe(43));
    expect(getNFTInfo).toHaveBeenCalledWith('10934');
    expect(result.current.reactionCounts).toMatchObject({ like: 15, love: 28 });
    expect(result.current.commentCount).toBe(2);
  });

  it('asks for nothing while the card is off screen', () => {
    const { result } = renderHook(() => useLivePostEngagement({ ...stream, postLikes: 7 }, false), { wrapper: wrap() });
    expect(getNFTInfo).not.toHaveBeenCalled();
    expect(result.current.likeCount).toBe(7);
  });
});
