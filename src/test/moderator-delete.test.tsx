import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PostMenuHost from '@/components/app/post-menu/PostMenuHost';
import { ModeratorDeleteRow } from '@/components/app/post-menu/ModeratorDeleteRow';
import { closePostMenu, openPostMenu } from '@/lib/post-menu';

const MODERATOR = '0xEC4E2c7417f781b35d830671f013b3b91f29ba64';
const AUTHOR = '0x1111111111111111111111111111111111111111';
const api = vi.hoisted(() => ({ wallet: '' as string | null, modDeletePost: vi.fn(), deletePost: vi.fn() }));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: api.wallet, isAuthenticated: !!api.wallet, openLoginModal: vi.fn() }) }));
vi.mock('@/lib/api/dehub', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/api/dehub')>(),
  modDeletePost: api.modDeletePost, deletePost: api.deletePost, isFollowing: vi.fn().mockResolvedValue(false),
}));
vi.mock('@/hooks/use-superpowers', () => ({ useSuperpowers: () => ({ data: null }) }));
vi.mock('@/hooks/use-bookmarks', () => ({ useBookmarkPost: () => ({ isBookmarked: false, toggleBookmark: vi.fn() }) }));
vi.mock('@/hooks/use-pins', () => ({ useTogglePin: () => ({ mutate: vi.fn() }), useIsPostPinned: () => false }));
vi.mock('@/hooks/use-follow', () => ({ useFollow: () => ({ isFollowing: false, toggleFollow: vi.fn() }) }));
vi.mock('@/hooks/use-link-copy-count', () => ({ usePostLinkCopyCount: () => ({ data: 0 }), useTrackPostLinkCopy: () => vi.fn() }));

const wrap = (ui: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>,
);
const open = (authorId: string) => act(() => openPostMenu({ x: 10, y: 10 }, { id: '42', authorId, authorHandle: 'someone' }));

beforeEach(() => { api.modDeletePost.mockResolvedValue({ result: true }); });
afterEach(() => { act(() => closePostMenu()); vi.clearAllMocks(); });

it('lets a moderator delete somebody else’s post from the right-click menu, after one confirm', async () => {
  api.wallet = MODERATOR;
  wrap(<PostMenuHost />);
  open(AUTHOR);
  fireEvent.click(await screen.findByRole('menuitem', { name: /delete post/i }));
  expect(api.modDeletePost).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button', { name: /delete post/i }));
  await waitFor(() => expect(api.modDeletePost).toHaveBeenCalledWith(42));
  expect(api.deletePost).not.toHaveBeenCalled();
});

it('never offers it to anyone else', async () => {
  api.wallet = '0x2222222222222222222222222222222222222222';
  wrap(<><PostMenuHost /><ModeratorDeleteRow isOwn={false} tokenId={42} onSelect={() => {}} /></>);
  open(AUTHOR);
  await screen.findByRole('menuitem', { name: /report/i });
  expect(screen.queryByText(/delete post/i)).toBeNull();
});

it('leaves a moderator’s own post to the normal delete', () => {
  api.wallet = MODERATOR;
  wrap(<ModeratorDeleteRow isOwn tokenId={42} onSelect={() => {}} />);
  expect(screen.queryByText(/delete post/i)).toBeNull();
});
