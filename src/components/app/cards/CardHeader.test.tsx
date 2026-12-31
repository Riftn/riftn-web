import type { ReactNode } from 'react';
import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it, vi } from 'vitest';
import { socialAccount } from '@/hooks/use-social-avatar';
import { SocialAvatarImage } from './SocialAvatarImage';
import { CardHeader } from './CardHeader';

const { navigate, openMoment } = vi.hoisted(() => ({
  navigate: vi.fn(),
  openMoment: vi.fn(),
}));

const batch = vi.hoisted(() => vi.fn().mockResolvedValue([]));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountSummariesMixed: batch }));
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
const auth = vi.hoisted(() => ({
  walletAddress: null as string | null,
  user: null as { address: string; avatarImageUrl: string } | null,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/components/ui/avatar', () => ({
  Avatar: 'span',
  AvatarFallback: 'span',
  AvatarImage: 'img',
}));
vi.mock('@/components/app/BadgeIcon', () => ({ BadgeIcon: () => <span role="button" tabIndex={0} aria-label="Megalodon" /> }));
vi.mock('@/components/app/NewMemberChip', () => ({ NewMemberChip: () => null }));
vi.mock('@/components/app/ProfileHoverCard', () => ({ ProfileHoverCard: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/lib/route-preload', () => ({ preloadRoute: vi.fn() }));
vi.mock('@/lib/api/dehub/post-stats', () => ({ reportPostEvent: vi.fn() }));
vi.mock('@/components/app/LiveRipple', () => ({
  LiveRipple: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/components/app/stories/MomentFace', () => ({
  MomentFace: ({ children }: { children: ReactNode }) => (
    <span onClickCapture={event => { event.stopPropagation(); openMoment(); }}>{children}</span>
  ),
}));

it('opens the author from a post detail avatar and keeps the Moment shortcut in the feed', () => {
  const client = new QueryClient();
  const header = (postPage: boolean) => (
    <QueryClientProvider client={client}>
      <CardHeader username="Araf" creatorUsername="araf" avatarSeed="" contentType="post" postPage={postPage} />
    </QueryClientProvider>
  );
  const view = render(header(true));
  const badge = view.getByRole('button', { name: 'Megalodon' });
  expect(badge.closest('button')).toBeNull();
  fireEvent.click(badge);
  expect(navigate).not.toHaveBeenCalled();
  const tapAvatar = () => fireEvent.click(within(view.getByRole('button', { name: 'feed.viewProfile' })).getByText('A'));

  tapAvatar();
  expect(navigate).toHaveBeenCalledExactlyOnceWith('/araf');
  expect(openMoment).not.toHaveBeenCalled();

  navigate.mockClear();
  view.rerender(header(false));
  tapAvatar();
  expect(openMoment).toHaveBeenCalledOnce();
  expect(navigate).not.toHaveBeenCalled();
});

it('refreshes only the signed-in author’s picture on a cached feed card', async () => {
  const client = new QueryClient();
  const header = (creatorId: string) => (
    <QueryClientProvider client={client}>
      <CardHeader username="Araf" creatorId={creatorId} avatarSeed="https://example.org/old.jpg" contentType="post" />
    </QueryClientProvider>
  );
  auth.walletAddress = '0xAb';
  auth.user = { address: '0xAb', avatarImageUrl: 'https://example.org/old.jpg' };
  const view = render(header('0xab'));
  const picture = () => view.container.querySelector('img')?.getAttribute('src');
  expect(picture()).toBe('https://example.org/old.jpg');
  auth.user.avatarImageUrl = 'blob:new-avatar';
  view.rerender(header('0xab'));
  expect(picture()).toBe('blob:new-avatar');
  fireEvent.error(view.container.querySelector('img')!);
  expect(picture()).toBeUndefined();
  auth.user.avatarImageUrl = 'https://example.org/new.jpg';
  view.rerender(header('0xab'));
  expect(picture()).toBe('https://example.org/new.jpg');
  view.rerender(header('0xcd'));
  expect(picture()).toBe('https://example.org/old.jpg');
  auth.user = null;
  auth.walletAddress = null;
  view.rerender(header('0xab'));
  expect(picture()).toBe('https://example.org/old.jpg');
  await waitFor(() => expect(client.isFetching()).toBe(0));
});

it('shares a batch across feed, likes and grouped actors and isolates the next viewer', async () => {
  const client = new QueryClient();
  const rows = () => (
    <QueryClientProvider client={client}>
      <CardHeader username="A" creatorId="0xAA" avatarSeed="" contentType="post" />
      <SocialAvatarImage address="0xaa" alt="A" />
      <SocialAvatarImage address="0xbb" alt="B" fallback="old.jpg" />
    </QueryClientProvider>
  );
  batch.mockClear().mockResolvedValueOnce([
    { address: '0xAa', username: 'alice', avatarImageUrl: 'https://example.org/new.jpg' },
  ]);
  auth.walletAddress = '0x01';
  const actor = client.fetchQuery(socialAccount('username:alice', auth.walletAddress));
  const view = render(rows());
  await waitFor(() => expect(view.container.querySelectorAll('img[src="https://example.org/new.jpg"]')).toHaveLength(2));
  expect((await actor)?.address).toBe('0xAa');
  expect(batch).toHaveBeenCalledTimes(1);
  expect(batch).toHaveBeenCalledWith(['0xaa', '0xbb'], ['alice']);
  expect(view.getByAltText('B').getAttribute('src')).toBe('old.jpg');

  batch.mockRejectedValueOnce(new Error('offline'));
  auth.walletAddress = '0x02';
  view.rerender(rows());
  expect(view.queryByAltText('A')).toBeNull();
  await waitFor(() => expect(batch).toHaveBeenCalledTimes(2));
  expect(view.getByAltText('B').getAttribute('src')).toBe('old.jpg');
  auth.walletAddress = null;
});

it('has Follow on an opened post only, never on a feed card or your own post', async () => {
  auth.walletAddress = null;
  const client = new QueryClient();
  const header = (postPage: boolean) => (
    <QueryClientProvider client={client}>
      <CardHeader username="Araf" creatorId="0xAB" creatorUsername="araf" avatarSeed="" contentType="post" postPage={postPage} />
    </QueryClientProvider>
  );
  const view = render(header(false));
  expect(view.queryByRole('button', { name: 'follow.follow' })).toBeNull();
  view.rerender(header(true));
  // The button's file loads on demand, which can take over a second on a busy machine.
  expect(await view.findByRole('button', { name: 'follow.follow' }, { timeout: 10_000 })).toBeTruthy();
  auth.walletAddress = '0xab';
  view.rerender(header(true));
  expect(view.queryByRole('button', { name: 'follow.follow' })).toBeNull();
  auth.walletAddress = null;
}, 15_000);
