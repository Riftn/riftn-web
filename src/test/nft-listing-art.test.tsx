// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NftArt } from '@/components/app/nft-market/NftCard';
import { getNFTInfo } from '@/lib/api/dehub/feed';

vi.mock('@/lib/api/dehub/feed', () => ({ getNFTInfo: vi.fn() }));
vi.mock('@/contexts/AuthContext', async () => {
  const { createContext } = await import('react');
  return { AuthContext: createContext(null) };
});
vi.mock('@/lib/market/market', () => ({ CHAIN_LABEL: {} }));
vi.mock('@/components/app/war/WarHudIcon', () => ({
  ThemedIcon: () => <span data-testid="nft-placeholder" />,
}));

afterEach(cleanup);

it('recovers a listing image from the first gallery image when its snapshot fails', async () => {
  vi.mocked(getNFTInfo).mockResolvedValue({
    tokenId: 8691,
    imageUrls: ['nfts/images/8691-1.jpg', 'nfts/images/8691-2.jpg'],
  } as Awaited<ReturnType<typeof getNFTInfo>>);
  const client = new QueryClient();

  render(
    <QueryClientProvider client={client}>
      <NftArt src="https://api.dehub.io/broken.jpg" postTokenId="8691" alt="Album cover" />
    </QueryClientProvider>,
  );

  expect(getNFTInfo).not.toHaveBeenCalled();
  fireEvent.error(screen.getByRole('img', { name: 'Album cover' }));
  const recovered = await screen.findByRole('img', { name: 'Album cover' });
  expect(recovered.getAttribute('src')).toContain('/feed-images/8691-1.jpg');
  expect(getNFTInfo).toHaveBeenCalledOnce();
});
