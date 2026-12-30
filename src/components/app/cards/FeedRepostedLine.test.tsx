import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { FeedRepostedLine } from './FeedRepostedLine';
import { markReposted, unmarkReposted } from '@/lib/repost-cache';

const { reposters } = vi.hoisted(() => ({ reposters: vi.fn() }));
vi.mock('@/lib/api/dehub', () => ({ getPostReposters: reposters }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xAbC' }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, o: { name?: string }) => (key === 'feed.youReposted' ? 'You reposted' : `${o.name} reposted`) }),
}));
afterEach(cleanup);

const show = (props: React.ComponentProps<typeof FeedRepostedLine>) => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter><FeedRepostedLine {...props} /></MemoryRouter></QueryClientProvider>,
);

it('says "You reposted" for the viewer, from the feed item or from the reposters list', async () => {
  reposters.mockResolvedValue({ items: [{ address: '0xabc', displayName: 'Mal' }] });
  show({ tokenId: '1', repostCount: 1, isReposted: true });
  expect(screen.getByText('You reposted')).toBeTruthy();
  cleanup();
  show({ tokenId: '2', repostCount: 1 });
  expect(await screen.findByText('You reposted')).toBeTruthy();
});

it('names someone else, and follows the viewer reposting and undoing', async () => {
  reposters.mockResolvedValue({ items: [{ address: '0xabc', displayName: 'Mal' }, { address: '0xdef', displayName: 'Nick' }] });
  show({ tokenId: '3', repostCount: 2 });
  await screen.findByText('You reposted');
  act(() => unmarkReposted('3'));
  expect(await screen.findByText('Nick reposted')).toBeTruthy();
  act(() => markReposted('3'));
  expect(screen.getByText('You reposted')).toBeTruthy();
});
