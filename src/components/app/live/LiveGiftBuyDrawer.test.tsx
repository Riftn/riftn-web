import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveGiftBuyDrawer } from './LiveGiftBuyDrawer';

const mocks = vi.hoisted(() => ({ sale: 'on' as 'on' | 'off' | 'loading' }));
vi.mock('@/contexts/AuthContext', async () => ({
  AuthContext: (await import('react')).createContext(null),
  useAuth: () => ({ walletAddress: '0xviewer' }),
}));
vi.mock('@/components/app/wallet/CryptoTokenBuy', () => ({
  useCryptoTopupState: () => mocks.sale,
  CryptoTokenBuy: ({ onDelivered }: { onDelivered: () => void }) => <button onClick={onDelivered}>Token packs</button>,
}));
vi.mock('@/components/app/token-launch/TokenLaunchNotify', () => ({ TokenLaunchNotify: () => <div>Launch list</div> }));
vi.mock('@/components/app/NearIntentBuy', () => ({ NearIntentBuy: () => null }));
vi.mock('@/lib/stripe', () => ({ getStripe: vi.fn(), isPaymentsConfigured: () => false }));
vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ open, children }: any) => (open ? <div>{children}</div> : null),
  DrawerContent: ({ children }: any) => <div>{children}</div>,
  DrawerHeader: ({ children }: any) => <div>{children}</div>,
  DrawerTitle: ({ children }: any) => <h2>{children}</h2>,
}));

const show = (onFunded = vi.fn()) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LiveGiftBuyDrawer open onOpenChange={vi.fn()} neededDhb={1} onFunded={onFunded} />
    </QueryClientProvider>,
  );
  return onFunded;
};

beforeEach(() => { mocks.sale = 'on'; });

describe('buying Tokens from a live', () => {
  it('sells Token packs in the drawer and hands back once they arrive', () => {
    const onFunded = show();
    expect(screen.queryByText('Launch list')).toBeNull();
    fireEvent.click(screen.getByText('Token packs'));
    expect(onFunded).toHaveBeenCalledOnce();
  });

  it('keeps the launch list for when the server has Token sales off', () => {
    mocks.sale = 'off';
    show();
    expect(screen.getByText('Launch list')).toBeTruthy();
    expect(screen.queryByText('Token packs')).toBeNull();
  });
});
