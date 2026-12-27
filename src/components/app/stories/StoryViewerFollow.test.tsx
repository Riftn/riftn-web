import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { StoryViewer } from './StoryViewer';
import type { ShelfEntry } from '@/lib/api/dehub/stories';
import { setFollowOverride } from '@/hooks/use-follow';
import { getFollowStatusBatch } from '@/lib/api/dehub';

vi.mock('@/contexts/AuthContext', async () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: 'viewer' }), AuthContext: (await import('react')).createContext(null) }));
vi.mock('@/hooks/use-story-shelf', () => ({ useRefreshStoryShelf: () => vi.fn() }));
vi.mock('./story-reply', () => ({ sendStoryReply: vi.fn() }));
vi.mock('@/lib/api/dehub', async load => ({ ...await load<typeof import('@/lib/api/dehub')>(), getFollowStatusBatch: vi.fn() }));

function open(address: string) {
  const item = {
    id: 'story-' + address, audience: 'everyone', type: 'photo', status: 'ready', durationMs: 5000, mentions: [],
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(), mediaUrl: '/photo.jpg',
  } as unknown as ShelfEntry['items'][number];
  // An activity tile knows nothing about follows, so it says false for everyone.
  const entry = { author: { address, username: address, displayName: address, avatarImageUrl: null }, own: false, items: [item], following: false, seen: false, latestAt: item.createdAt };
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <StoryViewer entries={[entry]} startAuthor={0} startItem={0} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
}
const plus = () => screen.queryByRole('button', { name: 'Follow' });

it('shows Follow only once it knows you are not following, and drops it as you follow', async () => {
  vi.mocked(getFollowStatusBatch).mockResolvedValue({ stranger: { isFollowing: false } } as never);
  open('stranger');
  expect(plus()).toBeNull();
  await waitFor(() => expect(plus()).toBeTruthy());
  act(() => setFollowOverride('stranger', true));
  expect(plus()).toBeNull();
});

it.each([{ isFollowing: true }, { isFollowing: false, isFollowRequestPending: true }])('hides Follow for %o', async state => {
  vi.mocked(getFollowStatusBatch).mockClear().mockResolvedValue({ friend: state } as never);
  open('friend');
  await waitFor(() => expect(getFollowStatusBatch).toHaveBeenCalled());
  await act(async () => { await new Promise(done => setTimeout(done, 20)); });
  expect(plus()).toBeNull();
});
