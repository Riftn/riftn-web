import { expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const state = vi.hoisted(() => ({ claimed: 0, max: 5 as number | null }));
const row = () => ({ id: 'l', token_id: '7', chain_id: 8453, seller_address: '0xs', quantity: 50, filled_quantity: 0, price_per_fraction: 0, status: 'active', max_per_person: state.max }) as any;
vi.mock('@/hooks/use-fraction-marketplace', () => ({ useFractionListings: () => ({ data: [row()], isError: false }) }));
vi.mock('@/hooks/use-fraction-claimed', () => ({ useMyClaimed: () => ({ data: state.claimed, isError: false }) }));
import { useFractionPurchaseGuard } from '@/hooks/use-fraction-purchase-guard';

const available = () => renderHook(() => useFractionPurchaseGuard(row(), '0xb', 1)).result.current.available;

it('lets one person claim up to the giveaway limit, counting earlier claims', () => {
  expect(available()).toBe(5);
  state.claimed = 4;
  expect(available()).toBe(1);
  state.claimed = 5;
  expect(available()).toBe(0);
  state.max = null;
  expect(available()).toBe(50);
});
