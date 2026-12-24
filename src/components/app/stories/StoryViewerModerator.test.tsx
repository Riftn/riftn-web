import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { StoryViewer } from './StoryViewer';
import type { ShelfEntry } from '@/lib/api/dehub/stories';

const api = vi.hoisted(() => ({ wallet: '', modDeleteStory: vi.fn().mockResolvedValue({ ok: true }), deleteStory: vi.fn() }));
vi.mock('@/contexts/AuthContext', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => ({ isAuthenticated: true, walletAddress: api.wallet }) }));
vi.mock('@/hooks/use-story-shelf', () => ({ useRefreshStoryShelf: () => vi.fn() }));
vi.mock('@/lib/api/dehub/stories', () => ({
  getStory: vi.fn(), markStoryViewed: vi.fn().mockResolvedValue({ ok: true }), deleteStory: api.deleteStory, modDeleteStory: api.modDeleteStory,
}));
vi.mock('./story-reply', () => ({ sendStoryReply: vi.fn() }));

function open(wallet: string) {
  api.wallet = wallet;
  const author = { address: 'owner', username: 'owner', displayName: 'Owner', avatarImageUrl: null };
  const moment = {
    id: 'story', audience: 'everyone', type: 'photo', status: 'ready', durationMs: 60000, mentions: [], mediaUrl: '/story.jpg',
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(),
  } as unknown as ShelfEntry['items'][number];
  const entry = { author, own: false, items: [moment], following: true, seen: false, latestAt: moment.createdAt };
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <StoryViewer entries={[entry]} startAuthor={0} startItem={0} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /more|options/i }));
}

it('lets a moderator delete somebody else’s story after one confirm', async () => {
  open('0xec4e2c7417f781b35d830671f013b3b91f29ba64');
  fireEvent.click(screen.getByText('Delete story'));
  expect(api.modDeleteStory).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Delete'));
  await waitFor(() => expect(api.modDeleteStory).toHaveBeenCalledWith('story'));
  expect(api.deleteStory).not.toHaveBeenCalled();
});

it('does not offer it to anyone else', () => {
  open('0x2222222222222222222222222222222222222222');
  expect(screen.getByText('Report')).toBeTruthy();
  expect(screen.queryByText('Delete story')).toBeNull();
});
