import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const read = vi.hoisted(() => ({ answer: (_: number | null) => {} }));
vi.mock('@/lib/api/token-holders', () => ({
  getFractionBalance: () => new Promise<number | null>(resolve => { read.answer = resolve; }),
}));
vi.mock('@/contexts/AuthContext', async importOriginal => ({
  ...await importOriginal<typeof import('@/contexts/AuthContext')>(),
  useAuth: () => ({ walletAddress: '0x00000000000000000000000000000000000000a1', isAuthenticated: true }),
}));
vi.mock('@/hooks/use-fraction-marketplace', () => ({
  TOTAL_FRACTIONS: 1000,
  useFractionListings: () => ({ data: [] }),
  useCreateListing: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/use-token-prices', () => ({ useTokenPrices: () => ({ data: undefined }) }));
vi.mock('@/components/app/fractions/SendFractionsDrawer', () => ({ SendFractionsDrawer: () => null }));
vi.mock('@/components/ui/drawer', () => {
  const Part = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return { Drawer: Part, DrawerContent: Part, DrawerHeader: Part, DrawerTitle: Part };
});

import { SellFractionsDrawer } from '@/components/app/fractions/SellFractionsDrawer';

const amount = () => screen.queryByRole('spinbutton', { name: /how many|howMany/i }) as HTMLInputElement | null;
const open = (held?: number) => render(
  <QueryClientProvider client={new QueryClient()}>
    <SellFractionsDrawer tokenId="7" held={held} open onOpenChange={() => {}} />
  </QueryClientProvider>,
);

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('opens complete with what the list says you hold, then goes by the contract', async () => {
  open(200);
  expect(amount()?.max).toBe('200');
  expect(amount()?.value).toBe('20');
  await act(async () => { read.answer(150); await Promise.resolve(); });
  await vi.waitFor(() => expect(amount()?.max).toBe('150'));
  expect(amount()?.value).toBe('20');
});

it('stays complete when the contract cannot be read', async () => {
  open(200);
  await act(async () => { read.answer(null); await new Promise(done => setTimeout(done, 20)); });
  expect(amount()?.max).toBe('200');
  expect(amount()?.value).toBe('20');
});

it('says so when nothing is known and the contract cannot be read', async () => {
  open();
  await act(async () => { read.answer(null); await Promise.resolve(); });
  await vi.waitFor(() => expect(screen.getByText(/couldn.t read|balanceReadFailed/i)).toBeTruthy());
  expect(amount()).toBeNull();
});

it('waits for the contract when nothing is known yet', async () => {
  open();
  expect(amount()).toBeNull();
  await act(async () => { read.answer(150); await Promise.resolve(); });
  await vi.waitFor(() => expect(amount()?.max).toBe('150'));
});

it('keeps the listing action outside the scrollable fields across quantity and duration changes', () => {
  open(1000);
  const checkFooter = () => {
    const body = document.querySelector('[data-drawer-scroll]')!;
    expect(body).toHaveClass('min-h-0', 'overflow-y-auto');
    const footer = body.nextElementSibling!;
    expect(footer).toHaveClass('shrink-0');
    const action = footer.querySelector('button')!;
    expect(action).toHaveClass('whitespace-normal', 'h-auto');
    return action;
  };
  expect(checkFooter()).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /all/i }));
  expect(amount()?.value).toBe('1000');
  fireEvent.click(screen.getByRole('tab', { name: /whole post|wholeSale.tab/i }));
  expect(checkFooter()).toBeDisabled();
  const days = screen.getAllByRole('tablist')[1].querySelectorAll('button');
  fireEvent.click(days[1]);
  expect(days[1]).toHaveAttribute('aria-selected', 'true');
  expect(days[1]).toHaveClass('min-h-12');
  fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '2' } });
  expect(checkFooter()).toBeEnabled();
});
