import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { QuotedPostEmbed } from './QuotedPostEmbed';

const navigate = vi.fn();
const toggle = vi.fn();
vi.mock('react-i18next', () => ({ useTranslation: () => ({
  t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue || key,
}) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: null }) }));
vi.mock('@/contexts/ShortsEnabledContext', () => ({ useShortsEnabled: () => ({ shortsEnabled: false }) }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => false }));
vi.mock('@/hooks/use-polls', () => ({ usePoll: () => ({ data: undefined }) }));
vi.mock('@/lib/post-warm', () => ({ warmPostData: vi.fn() }));
vi.mock('@/components/app/BadgedName', () => ({ BadgedName: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock('@/components/app/NewMemberChip', () => ({ NewMemberChip: () => null }));
vi.mock('@/hooks/use-image-soundtrack', () => ({
  useImageSoundtrack: () => ({ playing: false, loading: false, error: false, toggle, audioRef: { current: null } }),
}));

afterEach(() => { cleanup(); navigate.mockReset(); toggle.mockReset(); });

const tag = '[soundtrack:0:Str8%20MissiLLz%20Mix:%40iLLPeTiLL:https://api.audius.co/v1/tracks/Zp6ZvE7/stream?app_name=Riftn#t=257&end=287&src=audius]';

it('shows a quoted photo post song as a play capsule, not as its raw tag', () => {
  const post = {
    tokenId: 10361, postType: 'feed-images', description: `Hard work pays off 💪\r\n${tag}`,
    minterUser: { username: 'mike', displayName: 'Michael' },
  } as unknown as DeHubNFT;
  render(<QuotedPostEmbed quotedPost={post} />);
  expect(screen.getByText('Hard work pays off 💪')).toBeTruthy();
  expect(document.body.textContent).not.toContain('soundtrack:');
  expect(document.body.textContent).not.toContain('audius.co');
  const play = screen.getByRole('button', { name: /Str8 MissiLLz Mix/ });
  fireEvent.click(play);
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(navigate).not.toHaveBeenCalled();
});

it('hides a song tag the API cut short and still shows the song', () => {
  const cut = '[soundtrack:0:Str8%20MissiLLz%20Mix:%40iLLPeTiLL:https://api.audius.co/v1/tracks/Zp6ZvE7/stream?app_name=Riftn#t=257&end=287&src=audius&page=https%3A%2F%2Faudius.co%2FiLLP';
  const post = {
    tokenId: 10361, postType: 'feed-images', description: `Hard work pays off 💪\r\n${cut}`,
    minterUser: { username: 'mike', displayName: 'Michael' },
  } as unknown as DeHubNFT;
  render(<QuotedPostEmbed quotedPost={post} />);
  expect(screen.getByText('Hard work pays off 💪')).toBeTruthy();
  expect(document.body.textContent).not.toContain('soundtrack:');
  expect(document.body.textContent).not.toContain('audius.co');
  expect(screen.getByRole('button', { name: /Str8 MissiLLz Mix/ })).toBeTruthy();
});

it('puts a small picture beside the words, and keeps the full one in chats', () => {
  const post = {
    tokenId: 10361, postType: 'feed-images', description: 'Two hundred', imageUrls: ['feed-images/a.jpg'],
    minterUser: { username: 'mike', displayName: 'Michael' },
  } as unknown as DeHubNFT;
  const tile = () => document.querySelector('.size-\\[88px\\]');
  const small = render(<QuotedPostEmbed quotedPost={post} />);
  expect(small.container.querySelector('[data-glass-embed] .w-7.h-7')).toBeTruthy();
  expect(tile()).toBeTruthy();
  expect(document.querySelectorAll('img[src*="a.jpg"]')).toHaveLength(1);
  small.unmount();
  render(<QuotedPostEmbed quotedPost={post} full />);
  expect(tile()).toBeNull();
});
