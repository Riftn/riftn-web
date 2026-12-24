import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const now = vi.fn();
const tell = vi.fn(() => Promise.resolve());
let sheet: any = null;
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, walletAddress: '0xme' }) }));
vi.mock('@/lib/api/dehub/tv-pair', () => ({ getTvNowPlaying: () => now(), tellTvAboutTip: (...a: unknown[]) => tell(...(a as [])) }));
vi.mock('@/components/app/modals/TipModalLazy', () => ({ TipModalLazy: (p: any) => { sheet = p; return null; } }));

import { NowOnTv } from './NowOnTv';

const post = { id: 'tv', deviceName: 'Living room', tokenId: 7, title: 'Night drive', creatorAddress: '0xaaa', creatorName: 'Mia' };

describe('NowOnTv', () => {
  it('tips the creator that was on screen when Tip was pressed, then tells the TV', async () => {
    now.mockResolvedValue([post]);
    const client = new QueryClient();
    render(<QueryClientProvider client={client}><NowOnTv /></QueryClientProvider>);
    await screen.findByText('Night drive');
    fireEvent.click(screen.getByRole('button'));
    now.mockResolvedValue([{ ...post, tokenId: 8, title: 'Next', creatorAddress: '0xbbb' }]);
    await act(() => client.refetchQueries());
    await screen.findByText('Next');
    expect(sheet).toMatchObject({ open: true, creatorAddress: '0xaaa', tokenId: '7', creatorName: 'Mia' });
    sheet.onTipped(500);
    expect(tell).toHaveBeenCalledWith('tv', 500, 'Mia');
  });
});
