import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { CommunityFeed } from '@/components/app/communities/CommunityFeed';

const post = (tokenId: number, createdAt: string) => ({ tokenId, createdAt, minter: '0xa', postType: 'feed-simple', description: `post ${tokenId}` });
vi.mock('@/lib/api/dehub', () => ({
  searchNFTs: async () => ({ data: [post(12, '2026-12-31T10:00:00Z'), post(10, '2026-11-01T10:00:00Z')] }),
  getNFTInfo: async () => post(5, '2026-01-01T10:00:00Z'),
}));
vi.mock('@/lib/community-posts', () => ({
  listCommunityPostShares: async () => [{ token_id: 5, shared_by: '0xb', created_at: '2026-12-01T10:00:00Z' }],
  removeCommunityPost: async () => {},
}));
vi.mock('@/hooks/use-dexscreener', () => ({ useDexScreenerSearchMulti: () => ({ data: [] }) }));
vi.mock('@/hooks/use-cmc-market-cap', () => ({ useCmcMarketCap: () => ({ data: undefined }) }));
vi.mock('@/components/app/cards/PostCard', () => ({ PostCard: ({ post }: { post: { id: string } }) => <i>{post.id}</i> }));
for (const card of ['VideoCard', 'ImageCard']) vi.doMock(`@/components/app/cards/${card}`, () => ({ [card]: () => null }));

it('shows the newest post first, with an added post at the day it was added', async () => {
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter>
      <CommunityFeed communityId="c1" wallet={null} canModerate={false} communitySlug="deso" memberAddresses={new Set(['0xa'])} membersLoading={false} isMember />
    </MemoryRouter></QueryClientProvider>,
  );
  await vi.waitFor(() => expect([...container.querySelectorAll('i')].map(node => node.textContent)).toEqual(['12', '5', '10']));
});
