import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  quote: vi.fn(), confirm: vi.fn(), remember: vi.fn(), clear: vi.fn(), reconcile: vi.fn(), send: vi.fn(), toastTxError: vi.fn(),
  payTokens: vi.fn(), navigate: vi.fn(), tokenPay: { on: false, balance: null as number | null, short: false },
}));

vi.mock('@/components/app/LoadFailed', () => ({ LoadFailed: () => null }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/hooks/use-token-checkout', () => ({ useTokenCheckout: () => mocks.tokenPay }));
vi.mock('@/hooks/use-app-tokens', () => ({ APP_TOKENS_QUERY_KEY: 'app-tokens-me' }));
vi.mock('@/lib/subscription-pricing', () => ({ DHB_PRELISTING_USD: 0.001, dhbForUsd: (usd: number, rate: number) => usd / rate }));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn() } }));
vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div>{children}</div> : null),
  DrawerContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DrawerHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DrawerTitle: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/use-subscriptions', () => ({
  tokenPayError: () => null,
  useCreatorPlans: () => ({ isLoading: false, plans: [{ id: 'plan1', name: 'Fan', price: 10, duration: 1, currency: 'USDT', isPublished: true }] }),
}));
vi.mock('@/lib/api/dehub/live-hype', () => ({
  quoteSubscriptionGift: mocks.quote, confirmSubscriptionGift: mocks.confirm, payGiftWithTokens: mocks.payTokens,
  rememberPendingGift: mocks.remember, clearPendingGift: mocks.clear, reconcilePendingGifts: mocks.reconcile,
}));
vi.mock('@/lib/wallet/send', () => ({ sendERC20Token: mocks.send }));
vi.mock('@/lib/tx-error-toast', () => ({ toastTxError: mocks.toastTxError }));
vi.mock('@/lib/contracts', () => ({ BASE_CHAIN_ID: 8453 }));

import { GiftSubsDrawer } from '../GiftSubsDrawer';

function open(button = 'liveHype.gift.send') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GiftSubsDrawer open onOpenChange={() => {}} creatorAddress="0xcreator" streamId="stream1" />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText(button));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.tokenPay = { on: false, balance: null, short: false };
  mocks.reconcile.mockResolvedValue(undefined);
  mocks.quote.mockResolvedValue({
    giftId: 'g1', mode: 'random', count: 5, requested: 5, chainId: 8453,
    dhbToken: '0xdhb', treasuryAddress: '0xtreasury', dhbAmountWei: '1000000000000000000',
  });
  mocks.confirm.mockResolvedValue({ giftId: 'g1', status: 'granted', count: 5, granted: 5, recipients: [] });
});

describe('GiftSubsDrawer payment safety', () => {
  it('finishes earlier paid gifts when it opens', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <GiftSubsDrawer open onOpenChange={() => {}} creatorAddress="0xcreator" streamId="stream1" />
      </QueryClientProvider>,
    );
    expect(mocks.reconcile).toHaveBeenCalledOnce();
  });

  it('remembers the payment before waiting on its receipt', async () => {
    mocks.send.mockResolvedValue({ hash: '0xpaid', wait: () => Promise.reject(Object.assign(new Error('slow'), { code: 'TRANSACTION_CONFIRMATION_PENDING' })) });
    open();
    await waitFor(() => expect(mocks.toastTxError).toHaveBeenCalled());
    expect(mocks.remember).toHaveBeenCalledWith({ giftId: 'g1', hash: '0xpaid', chainId: 8453 });
    expect(mocks.clear).not.toHaveBeenCalled();
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it('does not confirm or keep a reverted transfer', async () => {
    mocks.send.mockResolvedValue({ hash: '0xbad', wait: () => Promise.resolve({ status: 0, hash: '0xbad' }) });
    open();
    await waitFor(() => expect(mocks.toastTxError).toHaveBeenCalled());
    expect(mocks.clear).toHaveBeenCalledWith('g1');
    expect(mocks.confirm).not.toHaveBeenCalled();
  });

  it('records and confirms the mined hash after a gas-price bump', async () => {
    mocks.send.mockResolvedValue({ hash: '0xoriginal', wait: () => Promise.resolve({ status: 1, hash: '0xmined' }) });
    open();
    await waitFor(() => expect(mocks.clear).toHaveBeenCalledWith('g1'));
    expect(mocks.remember).toHaveBeenLastCalledWith({ giftId: 'g1', hash: '0xmined', chainId: 8453 });
    expect(mocks.confirm).toHaveBeenCalledWith('g1', '0xmined', 8453);
  });

  it('confirms and clears a paid gift', async () => {
    mocks.send.mockResolvedValue({ hash: '0xok', wait: () => Promise.resolve({ status: 1, hash: '0xok' }) });
    open();
    await waitFor(() => expect(mocks.clear).toHaveBeenCalledWith('g1'));
    expect(mocks.confirm).toHaveBeenCalledWith('g1', '0xok', 8453);
    expect(mocks.toastTxError).not.toHaveBeenCalled();
  });

  it('keeps the wallet closed until checkout configuration resolves', () => {
    Object.assign(mocks.tokenPay, { unavailable: true });
    open();
    expect(mocks.quote).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it('pays from the token balance without touching the wallet', async () => {
    mocks.tokenPay = { on: true, balance: 90_000, short: false };
    mocks.payTokens.mockResolvedValue({ giftId: 'g1', status: 'granted', count: 5, granted: 5, recipients: [] });
    open();
    await waitFor(() => expect(mocks.payTokens).toHaveBeenCalledWith('g1'));
    expect(mocks.quote).toHaveBeenCalledWith('plan1', expect.objectContaining({
      paymentMethod: 'app_tokens', expectedUnitMicros: 10_000_000, expectedDuration: 1,
    }));
    expect(mocks.send).not.toHaveBeenCalled();
    expect(mocks.toastTxError).not.toHaveBeenCalled();
  });

  it('opens the tokens page when the balance is short', () => {
    mocks.tokenPay = { on: true, balance: 10, short: true };
    open('badgeShowcase.buyTokens');
    expect(mocks.navigate).toHaveBeenCalledWith('/app/buy');
    expect(mocks.quote).not.toHaveBeenCalled();
  });
});
