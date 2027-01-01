import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameTokens } from '@/components/app/arcade/GameTokens';
import { StayOnPage, usePackCheckout } from '@/components/app/wallet/usePackCheckout';

const state = vi.hoisted(() => ({ wallet: 'player' as string | null, kids: false, sale: 'on', receipt: 'pending', login: vi.fn() }));
vi.mock('@/contexts/AuthContext', async () => {
  const { createContext } = await import('react');
  return { AuthContext: createContext(null), useAuth: () => ({ walletAddress: state.wallet, openLoginModal: state.login }) };
});
vi.mock('@/hooks/use-kids-mode', () => ({ useKidsModeLock: () => state.kids }));
vi.mock('@/hooks/use-app-tokens', () => ({ APP_TOKENS_QUERY_KEY: 'app-tokens-me', useAppTokens: () => ({ data: { balance: '1500' } }) }));
vi.mock('@/components/app/wallet/cryptoTopup', () => ({ useCryptoTopupState: () => state.sale }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/app/arcade/GameTopup', () => ({ GameTopup: ({ title, onClose }: { title: string; onClose: () => void }) => <button onClick={onClose}>{`sheet ${title}`}</button> }));
vi.mock('@/lib/api/dehub/core', () => ({
  apiCall: async (path: string) => path.endsWith('/options') ? { packs: [5000], methods: ['paypal'], card: null }
    : path.endsWith('/start') ? { id: 'a'.repeat(64), url: 'https://pay.peer.xyz/?order=1' } : { tokens: 5000, state: state.receipt },
}));

beforeEach(() => Object.assign(state, { wallet: 'player', kids: false, sale: 'on', receipt: 'pending' }));
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });
const show = () => render(<GameTokens title="Smashed" path="/arcade/smashed" />);
const buyButton = () => screen.queryByRole('button', { name: 'badgeShowcase.buyTokens' });

it('opens the packs over the game and closes back to it', async () => {
  show();
  fireEvent.click(buyButton()!);
  fireEvent.click(await screen.findByText('sheet Smashed'));
  expect(screen.queryByText('sheet Smashed')).toBeNull();
});

it.each([['Kids Mode', { kids: true }], ['the phone app or a paused sale', { sale: 'off' }]])('is not there in %s', (_name, more) => {
  Object.assign(state, more);
  show();
  expect(buyButton()).toBeNull();
});

it('asks a guest to sign in and brings them back to the game', () => {
  state.wallet = null;
  show();
  fireEvent.click(buyButton()!);
  expect(state.login).toHaveBeenCalledWith({ path: '/arcade/smashed' });
});

function Pay() {
  const { options, start, receipt, status, payUrl } = usePackCheckout(5000);
  return <><button disabled={!options} onClick={() => void start('paypal', 'USD')}>pay</button><p>{receipt ? status.data?.state : 'none'}</p><i>{payUrl}</i></>;
}

it.each([['opened', true], ['blocked', false]])('pays in another tab (%s), keeps the game and says when the tokens are in', async (_name, allowed) => {
  const tab = { opener: window, location: { replace: vi.fn() }, close: vi.fn() };
  const open = vi.spyOn(window, 'open').mockReturnValue(allowed ? tab as unknown as Window : null);
  const arrived = vi.fn();
  const here = window.location.href;
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><StayOnPage.Provider value={arrived}><Pay /></StayOnPage.Provider></MemoryRouter></QueryClientProvider>);
  await waitFor(() => expect(screen.getByText('pay')).toBeEnabled());
  fireEvent.click(screen.getByText('pay'));
  expect(open).toHaveBeenCalledOnce();
  await screen.findByText('pending');
  if (allowed) expect(tab.location.replace).toHaveBeenCalledWith('https://pay.peer.xyz/?order=1');
  expect(screen.getByText('https://pay.peer.xyz/?order=1')).toBeTruthy();
  expect(window.location.href).toBe(here);
  expect(arrived).not.toHaveBeenCalled();
  state.receipt = 'credited';
  await waitFor(() => expect(arrived).toHaveBeenCalled(), { timeout: 6000 });
}, 10000);
