import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LoginWalletsStep } from './LoginWalletsStep';

const mocks = vi.hoisted(() => ({ ensure: vi.fn(), connect: vi.fn(), phone: false }));
vi.mock('@/lib/wagmi-wallets', () => ({ ensureWalletConnectors: mocks.ensure }));
vi.mock('@/lib/web3auth', () => ({ isMobileDevice: () => mocks.phone, isWalletInAppBrowser: () => false }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, fallback?: string | { defaultValue?: string }) => (typeof fallback === 'string' ? fallback : fallback?.defaultValue) || _key }) }));
vi.mock('@rainbow-me/rainbowkit', () => ({
  RainbowKitProvider: ({ children }: any) => <>{children}</>,
  darkTheme: () => ({}),
  WalletButton: { Custom: ({ children }: any) => children({ mounted: true, connect: mocks.connect }) },
}));
vi.mock('@/components/app/WagmiScope', () => ({ WagmiScope: ({ children }: any) => <>{children}</> }));
afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.phone = false; });

it('shows no detected-wallet card: tapping MetaMask goes straight to connect', async () => {
  const onWalletConnect = vi.fn();
  render(<LoginWalletsStep isConnecting={false} activeProvider={null} onWalletConnect={onWalletConnect} onWalletConnectConnect={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /MetaMask/ }));
  expect(onWalletConnect).toHaveBeenCalledWith('metamask', expect.any(Function));
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  expect(screen.queryByText('Switch account')).toBeNull();
  expect(screen.queryByText('Use a different wallet')).toBeNull();
});

it('draws every wallet at once and keeps an early WalletConnect tap until its code is in', async () => {
  const onWalletConnectConnect = vi.fn();
  render(<LoginWalletsStep isConnecting={false} activeProvider={null} onWalletConnect={vi.fn()} onWalletConnectConnect={onWalletConnectConnect} />);
  // Synchronous on purpose: nothing has had time to load yet.
  for (const name of ['MetaMask', 'Phantom', 'Trust Wallet', 'SafePal', 'WalletConnect']) expect(screen.getByRole('button', { name })).toBeEnabled();
  const row = screen.getByRole('button', { name: 'WalletConnect' });
  fireEvent.click(row);
  expect(row.querySelector('.animate-spin')).toBeTruthy();
  expect(onWalletConnectConnect).not.toHaveBeenCalled();
  await waitFor(() => expect(onWalletConnectConnect).toHaveBeenCalledWith(mocks.connect));
  expect(onWalletConnectConnect).toHaveBeenCalledTimes(1);
  expect(row.querySelector('.animate-spin')).toBeNull();
});

it('connects Trust directly on a computer', () => {
  const onWalletConnect = vi.fn();
  render(<LoginWalletsStep isConnecting={false} activeProvider={null} onWalletConnect={onWalletConnect} onWalletConnectConnect={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Trust Wallet' }));
  expect(onWalletConnect).toHaveBeenCalledWith('trust', expect.any(Function));
});

it('hands Trust to its app through RainbowKit on a phone', async () => {
  mocks.phone = true;
  const onWalletConnect = vi.fn();
  render(<LoginWalletsStep isConnecting={false} activeProvider={null} onWalletConnect={onWalletConnect} onWalletConnectConnect={vi.fn()} />);
  await act(async () => { await Promise.all([import('./LoginWalletKit'), import('@/lib/wagmi-wallets')]); });
  fireEvent.click(screen.getByRole('button', { name: 'Trust Wallet' }));
  await waitFor(() => expect(onWalletConnect).toHaveBeenCalledWith('trust', mocks.connect));
  expect(onWalletConnect).toHaveBeenCalledTimes(1);
});

it('opens SafePal where it is installed, and hands over through RainbowKit where it is not', async () => {
  const onWalletConnect = vi.fn();
  render(<LoginWalletsStep isConnecting={false} activeProvider={null} onWalletConnect={onWalletConnect} onWalletConnectConnect={vi.fn()} />);
  await act(async () => { await Promise.all([import('./LoginWalletKit'), import('@/lib/wagmi-wallets')]); });
  fireEvent.click(screen.getByRole('button', { name: 'SafePal' }));
  await waitFor(() => expect(onWalletConnect).toHaveBeenCalledWith('safepal', mocks.connect));

  vi.stubGlobal('safepalProvider', {});
  fireEvent.click(screen.getByRole('button', { name: 'SafePal' }));
  expect(onWalletConnect).toHaveBeenLastCalledWith('safepal', expect.any(Function));
  expect(onWalletConnect.mock.lastCall?.[1]).not.toBe(mocks.connect);
  vi.unstubAllGlobals();
});

it('recovers a failed connector initialization without trapping the user on a spinner', async () => {
  mocks.ensure.mockImplementationOnce(() => { throw new Error('Temporary connector failure'); });
  render(<LoginWalletsStep isConnecting={false} activeProvider={null} onWalletConnect={vi.fn()} onWalletConnectConnect={vi.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load wallets');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('button', { name: /MetaMask/ })).toBeEnabled();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(mocks.ensure).toHaveBeenCalledTimes(2);
});
