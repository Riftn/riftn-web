import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

const voteOnPost = vi.fn();
const reactToPost = vi.fn();

vi.mock('@/lib/api/dehub', () => ({
  voteOnPost: (...args: unknown[]) => voteOnPost(...args),
  reactToPost: (...args: unknown[]) => reactToPost(...args),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, walletAddress: '0xviewer', openLoginModal: vi.fn() }),
}));
vi.mock('@/hooks/use-engagement-weight', () => ({ useEngagementWeight: () => 1 }));
vi.mock('@/hooks/use-link-copy-count', () => ({
  usePostLinkCopyCount: () => ({ data: 0 }),
  useLinkCopyFloor: () => 0,
  useTrackPostLinkCopy: () => vi.fn(),
}));
vi.mock('@/hooks/use-post-tip-count', () => ({ useViewerTippedPost: () => false, usePostTopGift: () => undefined, biggerGift: () => undefined }));
vi.mock('@/components/app/cards/PostUtilityButtons', () => ({ PostUtilityButtons: () => null }));

import { ActionBar } from '@/components/app/cards/ActionBar';

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const heart = () => screen.getByRole('button', { name: /hold to (react|change your reaction)/ });

beforeEach(() => {
  window.innerWidth = 390;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  try { localStorage.clear(); } catch { /* storage may be unavailable */ }
});

describe('fast heart taps', () => {
  it('shows a second tap at once and sends it after the first one lands', async () => {
    let finishFirst: (value: unknown) => void = () => {};
    reactToPost.mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }));
    reactToPost.mockResolvedValue({});
    render(wrap(<ActionBar postId="301" likeCount={0} />));

    fireEvent.click(heart());
    expect(reactToPost).toHaveBeenCalledTimes(1);
    expect(heart()).not.toBeDisabled();

    // Second tap while the first is still out: the heart answers now.
    fireEvent.click(heart());
    expect(heart()).toHaveAccessibleName(/hold to react/);
    expect(reactToPost).toHaveBeenCalledTimes(1);

    await act(async () => { finishFirst({}); });
    expect(reactToPost).toHaveBeenCalledTimes(2);
    expect(reactToPost).toHaveBeenNthCalledWith(2, { tokenId: 301, reaction: 'love' });
  });

  it('drops queued taps when the one ahead fails, leaving the heart as it was', async () => {
    let failFirst: (error: unknown) => void = () => {};
    reactToPost.mockImplementationOnce(() => new Promise((_resolve, reject) => { failFirst = reject; }));
    render(wrap(<ActionBar postId="302" likeCount={0} />));

    fireEvent.click(heart());
    fireEvent.click(heart());
    fireEvent.click(heart());
    await act(async () => { failFirst(new Error('offline')); });
    expect(reactToPost).toHaveBeenCalledTimes(1);
    expect(heart()).toHaveAccessibleName(/hold to react/);
  });
});
