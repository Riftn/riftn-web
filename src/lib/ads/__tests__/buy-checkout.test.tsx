import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { PeerEstimate } from '@/components/app/wallet/PeerEstimate';
import { buyMethods } from '@/components/app/wallet/buyMethods';

const mocks = vi.hoisted(() => ({ start: vi.fn(), open: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: 'buyer' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
vi.mock('@/components/app/wallet/PeerCheckout', () => ({ PeerCheckout: () => null }));
vi.mock('@/components/app/wallet/PackCurrency', () => ({ PackCurrency: () => null }));
vi.mock('@/components/app/wallet/usePeerEstimate', () => ({ currencies: ['USD'] }));
vi.mock('@/components/app/wallet/usePackRates', () => ({
  usePackRates: () => ({ active: false, open: mocks.open, currency: 'USD' }),
}));
vi.mock('@/lib/api/dehub/core', () => ({
  apiCall: async (path: string, input: unknown) => {
    if (path === '/api/app-tokens/fiat/options') return {
      packs: [5000, 25000], ads: { min: 5000, max: 1000000, step: 1000 },
      methods: ['paypal', 'wise'], card: 'peer_wallet',
    };
    mocks.start(path, input);
    throw new Error('Checkout offline');
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.removeItem('riftn.buy.method');
});

it.each([['buy', 25], ['ads', 25], ['ads', 17]] as const)(
  'offers the same payment shortcuts and starts the chosen card order from %s at $%i',
  async (from, usd) => {
    const crypto = vi.fn();
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><PeerEstimate usd={usd} from={from} onCrypto={crypto} /></MemoryRouter>
      </QueryClientProvider>,
    );
    const methods = () => Array.from(container.querySelectorAll('[data-buy-method]'), b => b.getAttribute('data-buy-method'));
    expect(methods()).toEqual(buyMethods(true, false));
    fireEvent.click(container.querySelector('button[aria-expanded="false"]')!);
    expect(methods()).toEqual(buyMethods(true, true));
    fireEvent.click(container.querySelector('[data-buy-method="crypto"]')!);
    expect(crypto).toHaveBeenCalledOnce();
    fireEvent.click(container.querySelector('[data-buy-method="paypal"]')!);
    expect(mocks.open).toHaveBeenCalledWith('paypal');
    await waitFor(() => expect(container.querySelector('.pack-card')).toBeTruthy());
    fireEvent.click(container.querySelector('.pack-card')!);
    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith('/api/app-tokens/fiat/start', expect.objectContaining({
      method: 'POST', requiresAuth: true,
      body: { method: 'peer_wallet', tokens: usd * 1000, currency: 'USD', from, key: expect.any(String) },
    })));
    expect(mocks.start).toHaveBeenCalledOnce();
  },
);
