import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const asked = vi.hoisted(() => [] as string[][]);
const viewer = vi.hoisted(() => ({ walletAddress: '0xME' as string | null }));
const row = (token_id: string, seller_address: string, price_per_fraction: number, filled_quantity = 0) => (
  { id: `${token_id}-${seller_address}`, token_id, seller_address, price_per_fraction, quantity: 10, filled_quantity }
);
const rows = vi.hoisted(() => ({ list: [] as unknown[] }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ in: (_: string, ids: string[]) => {
    asked.push(ids);
    return { eq: () => ({ order: async () => ({ data: rows.list, error: null }) }) };
  } }) }) },
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => viewer }));
vi.mock('@/components/app/fractions/BuyFractionDrawer', () => ({
  BuyFractionDrawer: ({ listing, open }: { listing: { id: string }; open: boolean }) => (open ? <button data-testid="sheet">{listing.id}</button> : null),
}));

import { PostShopButton } from '@/components/app/cards/PostShopButton';

describe('the trolley on a post', () => {
  it('asks once for a whole screenful, shows only on posts somebody else sells, and opens the cheapest', async () => {
    rows.list = [row('1', '0xme', 1), row('1', '0xa', 5), row('1', '0xb', 9), row('2', '0xme', 1), row('3', '0xa', 1, 10)];
    const card = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <div onClick={card}>
          {['1', '2', '3', '4'].map((id) => <div key={id} data-testid={`post-${id}`}><PostShopButton tokenId={id} /></div>)}
        </div>
      </QueryClientProvider>,
    );
    const trolley = await screen.findByRole('button');
    expect(asked).toEqual([['1', '2', '3', '4']]);
    expect(screen.getByTestId('post-1')).toContainElement(trolley);
    fireEvent.click(trolley);
    const sheet = await screen.findByTestId('sheet');
    expect(sheet).toHaveTextContent('1-0xa');
    // A tap in the sheet must not open the post behind it.
    fireEvent.click(sheet);
    await waitFor(() => expect(card).not.toHaveBeenCalled());
  });
});
