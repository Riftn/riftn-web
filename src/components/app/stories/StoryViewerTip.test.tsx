import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { StoryViewer } from './StoryViewer';
import type { ShelfEntry } from '@/lib/api/dehub/stories';

const tip = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AuthContext', async () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: 'viewer' }), AuthContext: (await import('react')).createContext(null) }));
vi.mock('@/hooks/use-story-shelf', () => ({ useRefreshStoryShelf: () => vi.fn() }));
vi.mock('./story-reply', () => ({ sendStoryReply: vi.fn() }));
vi.mock('@/components/app/modals/TipModalLazy', () => ({ TipModalLazy: (props: unknown) => { tip(props); return null; } }));

it('opens the gifts over the story, aimed at its own diamond', () => {
  const item = {
    id: 's1', audience: 'everyone', type: 'photo', status: 'ready', durationMs: 5000, mentions: [],
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(), mediaUrl: '/photo.jpg',
  } as unknown as ShelfEntry['items'][number];
  const entry = { author: { address: 'maker', username: 'maker', displayName: 'Maker', avatarImageUrl: null }, own: false, items: [item], following: true, seen: false, latestAt: item.createdAt };
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <StoryViewer entries={[entry]} startAuthor={0} startItem={0} onClose={vi.fn()} />
  </QueryClientProvider></MemoryRouter>);
  const gem = screen.getByRole('button', { name: 'Tip' });
  expect(gem.dataset.tipPost).toBe('story:s1');
  fireEvent.click(gem);
  expect(tip.mock.lastCall![0]).toMatchObject({ open: true, gemSpot: 'story:s1', aboveMoment: true, creatorAddress: 'maker' });
});
