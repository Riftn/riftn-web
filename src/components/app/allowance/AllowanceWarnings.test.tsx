import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const GB = 1024 ** 3;
const quota = { textPostsUsed: 0, textPostsPerDay: 10, homePostsRemaining: 10, mediaBytesPerDay: GB, mediaBytesUsed: GB };
vi.mock('@/lib/api/dehub', () => ({ getPostQuota: vi.fn(async () => quota) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xme' }) }));

import { HomePostsWarning, ReplayRoomPill } from './AllowanceWarnings';

const show = (minutes: number, whole = false) => render(
  <QueryClientProvider client={new QueryClient()}><ReplayRoomPill since={Date.now() - minutes * 60_000} whole={whole} /></QueryClientProvider>,
);

describe('allowance warnings', () => {
  it('a live hears about its replay near the end, and a minted one never does', async () => {
    const { container, unmount } = show(125);
    await waitFor(() => expect(container.querySelector('[data-replay-room="full"]')).not.toBeNull());
    unmount();
    const early = show(30);
    const minted = show(200, true);
    await new Promise(done => setTimeout(done, 50));
    expect(early.container.querySelector('a')).toBeNull();
    expect(minted.container.querySelector('a')).toBeNull();
  });

  it('a post hears about Home only when it is nearly used up', () => {
    const { rerender } = render(<HomePostsWarning text quota={quota as never} />);
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<HomePostsWarning text quota={{ ...quota, homePostsRemaining: 0 } as never} />);
    expect(screen.getByRole('link').getAttribute('href')).toContain('daily-allowance');
    rerender(<HomePostsWarning text={false} quota={{ ...quota, tier: 'Crab', homePostsRemaining: 0 } as never} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
