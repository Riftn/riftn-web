import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BuyTokensDial, packMakes } from './BuyTokensDial';
import { lastBuyMethod, rememberBuyMethod } from './buyMethods';

vi.mock('react-i18next', () => ({ useTranslation: () => ({
  t: (_key: string, options: Record<string, unknown>) => String(options?.defaultValue ?? _key).replace(/{{(\w+)}}/g, (_match, name) => String(options[name])),
}) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { username: 'ava' } }) }));
vi.mock('@/hooks/use-self-badge-balance', () => ({ useSelfBadge: () => ({ lock: undefined }) }));
vi.mock('@/hooks/use-badge-scale', () => ({ useBadgeScale: () => 1 }));
vi.mock('@/i18n/badge-tier-label', () => ({ useBadgeTierLabel: () => (name: string) => name }));

const packs = [1000, 5000, 10000, 25000, 50000, 100000];
function show(value: number, held: number) {
  const on = { change: vi.fn(), pay: vi.fn(), buy: vi.fn() };
  render(<BuyTokensDial packs={packs} value={value} onChange={on.change} owned={held} balance={held}
    price="$10" payLabel="PayPal" onPayWith={on.pay} onBuy={on.buy} />);
  return on;
}

describe('BuyTokensDial', () => {
  it('counts what a pack makes, with a short clip for the smallest', () => {
    expect(packMakes(10000)).toEqual({ seconds: 8, videos: 6, pictures: 50 });
    expect(packMakes(1000)).toEqual({ seconds: 4, videos: 1, pictures: 5 });
  });

  it('names the badge a pack unlocks and slides between packs', () => {
    const on = show(10000, 520);
    expect(screen.getByText('You get the Crab badge')).toBeTruthy();
    expect(screen.getByText('14,480 more for Ghost Lobster')).toBeTruthy();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '4' } });
    expect(on.change).toHaveBeenCalledWith(50000);
    fireEvent.click(screen.getByText('Buy 10,000 Tokens for $10'));
    expect(on.buy).toHaveBeenCalled();
    fireEvent.click(screen.getByText('PayPal'));
    expect(on.pay).toHaveBeenCalled();
  });

  it('keeps the badge of a holder past the largest pack', () => {
    show(10000, 1_204_500);
    expect(screen.getByText('You keep Crocodile')).toBeTruthy();
  });

  it('remembers only a way to pay that exists', () => {
    rememberBuyMethod('paypal');
    expect(lastBuyMethod()).toBe('paypal');
    localStorage.setItem('riftn.buy.method', 'gone');
    expect(lastBuyMethod()).toBeNull();
  });
});
