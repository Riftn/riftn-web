import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const ME = '0x737a2ef51dada6c163ea4a8a91a59b0c6bf91f47';
const h = vi.hoisted(() => ({
  steps: [] as string[],
  balance: 1000 as number | null,
  open: [] as { id: string }[],
  signer: '',
  burnFails: false,
  postDeleted: true,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in', 'limit', 'ilike']) q[m] = () => q;
      q.update = () => { h.steps.push('unlist'); return q; };
      q.then = (done: (v: unknown) => void) => done({ data: table === 'fraction_trades' ? h.open : null, error: null });
      return q;
    },
  },
}));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (q: unknown) => q }));
vi.mock('@/lib/market/market', () => ({ walletAddress: async () => h.signer }));
vi.mock('@/lib/market/burn', () => ({
  burnNft: async (target: { tokenId: string; chainId: number }, _from: string, amount: bigint) => {
    if (h.burnFails) throw new Error('nope');
    h.steps.push(`burn ${amount} of ${target.tokenId} on ${target.chainId}`);
    return { hash: '0x1', wait: async () => ({ status: 1, hash: '0x1' }) };
  },
}));
vi.mock('@/lib/api/token-holders', () => ({
  TOTAL_FRACTIONS: 1000,
  DEHUB_CONTRACTS: { 8453: '0xc' },
  getFractionBalance: async () => h.balance,
}));
vi.mock('@/lib/api/dehub/collect', () => ({
  fetchEditions: async () => ({ items: { '77': { minted: true, chainId: 8453, supply: 1000, kind: 'fraction' } } }),
}));
vi.mock('@/lib/api/dehub', () => ({
  deletePost: async () => { h.steps.push('delete post'); return { result: h.postDeleted }; },
}));
vi.mock('@/hooks/use-fraction-marketplace', () => ({ invalidateFractionQueries: () => {} }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { AuthContext } from '@/contexts/AuthContext';
import { DeletePostModal } from '@/components/app/modals/DeletePostModal';
import { deleteFractions, wholePostOf } from '@/lib/delete-fractions';

const post = { tokenId: '77', chainId: 8453 };

beforeEach(() => {
  Object.assign(h, { steps: [], balance: 1000, open: [], signer: ME, burnFails: false, postDeleted: true });
  toast.success.mockClear();
  toast.error.mockClear();
});

describe('deleteFractions', () => {
  it('takes the listings down, then burns all 1,000', async () => {
    await deleteFractions(ME, post);
    expect(h.steps).toEqual(['unlist', 'burn 1000 of 77 on 8453']);
  });

  it.each([
    ['a buyer is waiting', { open: [{ id: 'x' }] }, 'owed'],
    ['someone else holds some', { balance: 999 }, 'not-all'],
    ['the balance could not be read', { balance: null }, 'unread'],
    ['another wallet would sign', { signer: '0xother' }, 'wallet'],
  ])('sends nothing when %s', async (_name, state, problem) => {
    Object.assign(h, state);
    await expect(deleteFractions(ME, post)).rejects.toMatchObject({ problem });
    expect(h.steps).toEqual([]);
  });

  it('burns just the ones held when a part is fine', async () => {
    h.balance = 40;
    await deleteFractions(ME, post, true);
    expect(h.steps).toEqual(['unlist', 'burn 40 of 77 on 8453']);
    h.balance = 0;
    await expect(deleteFractions(ME, post, true)).rejects.toMatchObject({ problem: 'not-all' });
  });

  it('only offers it for a post held whole', async () => {
    expect(await wholePostOf(ME, '77')).toEqual(post);
    h.balance = 999;
    expect(await wholePostOf(ME, '77')).toBeNull();
  });
});

describe('Delete post', () => {
  const open = () => render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={{ walletAddress: ME } as never}>
        <DeletePostModal open onOpenChange={() => {}} tokenId="77" />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

  it('leaves the fractions alone unless ticked', async () => {
    open();
    await screen.findByText('Delete its 1,000 fractions too');
    fireEvent.click(button('Delete Post'));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(h.steps).toEqual(['delete post']);
  });

  it('needs the second tick, then deletes the post before the fractions', async () => {
    open();
    fireEvent.click(await screen.findByRole('checkbox', { name: /Delete its 1,000/ }));
    expect(button('Delete both').disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /can’t be undone/ }));
    fireEvent.click(button('Delete both'));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(h.steps).toEqual(['delete post', 'unlist', 'burn 1000 of 77 on 8453']);
  });

  it('says so when the post went but the fractions stayed', async () => {
    h.burnFails = true;
    open();
    fireEvent.click(await screen.findByRole('checkbox', { name: /Delete its 1,000/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /can’t be undone/ }));
    fireEvent.click(button('Delete both'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('still yours')));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('shows no tick when someone else holds fractions', async () => {
    h.balance = 900;
    open();
    await new Promise((r) => setTimeout(r, 60));
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
