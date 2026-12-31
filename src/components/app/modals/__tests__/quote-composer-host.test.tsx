import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { canQuotePost, openQuoteComposer } from '@/features/post/lib/quote-composer';
import { QuoteComposerHost } from '../QuoteComposerHost';

const mocks = vi.hoisted(() => ({
  get: vi.fn(), login: vi.fn(), error: vi.fn(), signedIn: true,
  t: (key: string) => key,
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('sonner', () => ({ toast: { error: mocks.error } }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: mocks.signedIn, walletAddress: 'viewer', openLoginModal: mocks.login }),
}));
vi.mock('@/lib/api/dehub/feed', () => ({ getNFTInfo: mocks.get }));
vi.mock('@/features/post/PostModal', () => ({
  PostModal: ({ isOpen, quotedPost, initialQuoteDraft }: {
    isOpen: boolean; quotedPost: DeHubNFT; initialQuoteDraft?: { text: string };
  }) => isOpen ? <div role="dialog">{quotedPost.tokenId} {initialQuoteDraft?.text}</div> : null,
}));

const post = (tokenId: number): DeHubNFT => ({
  tokenId, minter: 'author', name: 'original', createdAt: '', imageUrl: '', postType: 'image',
});
function mount() {
  render(<QueryClientProvider client={new QueryClient()}><QuoteComposerHost /></QueryClientProvider>);
}
beforeEach(() => { vi.clearAllMocks(); mocks.signedIn = true; });
afterEach(cleanup);

it('opens the standard post modal from a card without a lookup', async () => {
  mount();
  act(() => openQuoteComposer(post(71)));
  expect((await screen.findByRole('dialog')).textContent?.trim()).toBe('71');
  expect(mocks.get).not.toHaveBeenCalled();
});

it('restores a quote draft by id and keeps the original attached', async () => {
  mocks.get.mockResolvedValueOnce(post(82));
  mount();
  act(() => openQuoteComposer(82, {
    id: 'draft', text: 'my words', payload: { quotedTokenId: 82 },
    createdAt: new Date(), hasVideo: false, hasImage: false, hasAudio: false,
  }));
  expect((await screen.findByRole('dialog')).textContent).toBe('82 my words');
  expect(mocks.get).toHaveBeenCalledWith('82');
});

it('ignores an older lookup if another post is selected first', async () => {
  let finish!: (value: DeHubNFT) => void;
  mocks.get.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  mount();
  act(() => openQuoteComposer(51));
  await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('51'));
  act(() => openQuoteComposer(post(52)));
  await act(async () => { finish(post(51)); });
  expect((await screen.findByRole('dialog')).textContent?.trim()).toBe('52');
});

it('requires sign-in before loading a source', () => {
  mocks.signedIn = false;
  mount();
  act(() => openQuoteComposer(31));
  expect(mocks.login).toHaveBeenCalledOnce();
  expect(mocks.get).not.toHaveBeenCalled();
});

it('does not turn an unavailable or restricted source into a plain post', async () => {
  expect(canQuotePost(0)).toBe(false);
  expect(canQuotePost(1, 'followers')).toBe(false);
  expect(canQuotePost(1, 'public', 'nobody', true)).toBe(true);
  mocks.get.mockResolvedValueOnce({ ...post(12), quotePolicy: 'nobody' });
  mount();
  act(() => openQuoteComposer(12));
  await waitFor(() => expect(mocks.error).toHaveBeenCalledOnce());
  expect(screen.queryByRole('dialog')).toBeNull();
});
