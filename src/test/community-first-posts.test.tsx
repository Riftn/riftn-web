import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { PAGE_CODE } from '@/build/page-list';
import { CommunityFeed } from '@/components/app/communities/CommunityFeed';
import { searchNFTs } from '@/lib/api/dehub/feed';
import { holdPagePosts } from '@/lib/page-posts';

vi.mock('@/lib/community-posts', () => ({ listCommunityPostShares: async () => [], removeCommunityPost: async () => {} }));
vi.mock('@/hooks/use-dexscreener', () => ({ useDexScreenerSearchMulti: () => ({ data: [] }) }));
vi.mock('@/hooks/use-cmc-market-cap', () => ({ useCmcMarketCap: () => ({ data: undefined }) }));
vi.mock('@/components/app/cards/FeedCardSkeleton', () => ({ FeedCardSkeletonList: () => <div>grey cards</div> }));
for (const card of ['PostCard', 'VideoCard', 'ImageCard']) vi.doMock(`@/components/app/cards/${card}`, () => ({ [card]: () => <div>{card}</div> }));

const url = `https://api.dehub.io/api/${PAGE_CODE['communities-one'].data![0].replace('{id}', 'dehub')}`;
afterEach(() => { vi.unstubAllGlobals(); delete (window as Window & { __pagePosts?: unknown }).__pagePosts; });

it('takes the posts the page asked for before the app was there', async () => {
  const asked = vi.fn();
  vi.stubGlobal('fetch', asked);
  holdPagePosts(url, Promise.resolve({ result: [{ tokenId: 7 }] }));
  await expect(searchNFTs({ category: 'dehub', unit: 20, page: 0, sortMode: 'new' })).resolves.toMatchObject({ data: [{ tokenId: 7 }] });
  expect(asked).not.toHaveBeenCalled();
});

it('never says there are no posts before it knows the members', async () => {
  holdPagePosts(url, Promise.resolve({ result: [] }));
  const feed = (membersLoading: boolean) => (
    <QueryClientProvider client={client}><MemoryRouter>
      <CommunityFeed communityId="c1" wallet={null} canModerate={false} communitySlug="dehub" memberAddresses={new Set()} membersLoading={membersLoading} isMember={false} />
    </MemoryRouter></QueryClientProvider>
  );
  const client = new QueryClient();
  const { rerender, container } = render(feed(true));
  await vi.waitFor(() => expect(client.getQueryCache().getAll()[0].state.status).toBe('success'));
  expect(screen.getByText('grey cards')).toBeTruthy();
  rerender(feed(false));
  await vi.waitFor(() => expect(container.textContent).not.toContain('grey cards'));
});
