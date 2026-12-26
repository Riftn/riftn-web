import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PremiumPicker } from './PremiumPicker';

const state = vi.hoisted(() => ({ me: null as unknown, balance: 0, subscribe: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'en' }, t: (key: string, values?: { plan?: string; amount?: string }) => [key, values?.plan, values?.amount].filter(Boolean).join(' ') }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, openLoginModal: vi.fn() }) }));
vi.mock('@/hooks/use-premium', () => ({ usePremium: () => ({ me: state.me, onSale: true, change: { isPending: false, mutate: (act: () => unknown) => act() } }) }));
vi.mock('@/hooks/use-token-checkout', () => ({ useTokenCheckout: (cost: number) => ({ balance: state.balance, short: state.balance < cost }) }));
vi.mock('@/lib/api/dehub/premium', () => ({ subscribePremium: state.subscribe }));

const prices = { extra: '4990', family: '11990', xl: '50000' };
const show = () => render(<MemoryRouter><Routes>
  <Route path="/" element={<PremiumPicker />} />
  <Route path="/app/buy" element={<p>buy page</p>} />
</Routes></MemoryRouter>);

beforeEach(() => { state.me = { prices, paid: null }; state.balance = 6_000; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('starts the picked plan when the balance covers it', () => {
  show();
  expect(screen.getByText('1,010')).toBeTruthy();
  fireEvent.click(screen.getByText('premiumPlan.get Extra 4,990'));
  expect(state.subscribe).toHaveBeenCalledWith('extra');
});

it('says what is missing and opens the buy page instead of charging', () => {
  show();
  fireEvent.click(screen.getByText('Family'));
  expect(screen.getByText('topUp.short 5,990')).toBeTruthy();
  fireEvent.click(screen.getByText('tokenPacks.title'));
  expect(screen.getByText('buy page')).toBeTruthy();
  expect(state.subscribe).not.toHaveBeenCalled();
});

it('takes nothing today for a smaller plan', () => {
  state.me = { prices, paid: { plan: 'xl', status: 'active', paidUntil: '2027-01-19T10:00:00Z', cancelAtEnd: false, nextPlan: null } };
  state.balance = 0;
  show();
  expect((screen.getByText('premiumPlan.current') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByText('Extra'));
  fireEvent.click(screen.getByText('premiumPlan.switch'));
  expect(state.subscribe).toHaveBeenCalledWith('extra');
});
