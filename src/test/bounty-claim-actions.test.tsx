import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import BountySheet from '@/components/app/cards/BountySheet';
import { getBountyEligibility, submitBountyClaim } from '@/lib/bounty-claim';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: '0xabc', openLoginModal: vi.fn() }) }));
vi.mock('react-i18next', async (original) => ({ ...(await original<object>()), useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/bounty-claim', () => ({ getBountyEligibility: vi.fn(), submitBountyClaim: vi.fn() }));
vi.mock('@/components/ui/drawer', () => ({ DrawerHeader: ({ children }: any) => <div>{children}</div>, DrawerTitle: ({ children }: any) => <h2>{children}</h2> }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function mount(queries = client()) {
  return render(<QueryClientProvider client={queries}>
    <BountySheet tokenId="5588" open views={10} comments={5} amount={100} />
  </QueryClientProvider>);
}

describe('bounty claim actions', () => {
  it('offers and submits a commenter claim from the reward drawer', async () => {
    vi.mocked(getBountyEligibility).mockResolvedValue({ result: { commentor: { r: 'r', s: 's', v: 27 } } });
    vi.mocked(submitBountyClaim).mockResolvedValue('0xreceipt');
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'staking.claim' }));
    await waitFor(() => expect(submitBountyClaim).toHaveBeenCalledWith('5588', 'commentor'));
    expect(await screen.findByText('toasts.rewards_claimed')).toBeInTheDocument();
  });
  it('asks again each time the drawer opens, so a new comment counts', async () => {
    vi.mocked(getBountyEligibility).mockResolvedValueOnce({ error: 'Not Eligible' })
      .mockResolvedValue({ result: { commentor: { r: 'r', s: 's', v: 27 } } });
    const queries = client();
    const first = mount(queries);
    expect(await screen.findAllByText('drawers.bountyNotEligible')).toHaveLength(2);
    expect(screen.queryByText('Not Eligible')).toBeNull();
    first.unmount();
    mount(queries);
    expect(await screen.findByRole('button', { name: 'staking.claim' })).toBeEnabled();
  });
  it('says when the bounty has no money, and offers Retry when it could not ask', async () => {
    vi.mocked(getBountyEligibility).mockResolvedValueOnce({ error: 'This bounty has no rewards remaining.' });
    const first = mount();
    await screen.findByText('This bounty has no rewards remaining.');
    expect(screen.queryByText('drawers.bountyNotEligible')).toBeNull();
    first.unmount();
    vi.mocked(getBountyEligibility).mockRejectedValue(new Error('HTTP 502'));
    mount();
    expect(await screen.findByRole('button', { name: 'common.retry' })).toBeEnabled();
    expect(screen.queryByText('HTTP 502')).toBeNull();
  });
  it('does not offer another claim after the backend records payment', async () => {
    vi.mocked(getBountyEligibility).mockResolvedValue({ result: { commentor_claimed: true } });
    mount();
    await screen.findByText('toasts.rewards_claimed');
    expect(screen.queryByRole('button', { name: /staking.claim/ })).toBeNull();
  });
});
