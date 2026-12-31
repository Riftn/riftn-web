import { describe, expect, it, vi } from 'vitest';
import { useFractionListings, useFractionOffers } from '@/hooks/use-fraction-marketplace';
import { incomingBook, offerIdFrom, verifiedRows, offerNotice } from '@/lib/fraction-offer-status';

const read = vi.hoisted(() => ({
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  or: vi.fn().mockReturnThis(),
  order: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => read } }));
vi.mock('@tanstack/react-query', () => ({ useQuery: (opts: unknown) => opts, useQueryClient: () => ({}) }));
vi.mock('react', () => ({ useEffect: vi.fn() }));
vi.mock('@/lib/api/token-holders', () => ({}));
vi.mock('@/contexts/AuthContext', () => ({}));
vi.mock('@/lib/supabase-wallet-client', () => ({}));
vi.mock('@/lib/api/dehub/users', () => ({}));
vi.mock('@/lib/api/dehub/core', () => ({}));
vi.mock('@/lib/api/dehub/app-tokens', () => ({}));

const viewer = '0x' + 'a'.repeat(40);

it('rechecks the referenced bid and current listings without changing ordinary visits', async () => {
  const query = useFractionOffers('42', { viewer, offerId: 'original' }) as any;
  expect(query.refetchOnMount).toBe('always');
  const purchase = useFractionListings('42', false, true) as any;
  expect(purchase.staleTime).toBe(0);
  expect(purchase.refetchOnMount).toBeUndefined();
  expect((useFractionListings('42') as any).staleTime).toBe(30_000);
  expect((useFractionListings('42', true) as any).refetchOnMount).toBe('always');
  expect((useFractionOffers('42') as any).staleTime).toBe(30_000);
  read.order.mockResolvedValueOnce({ data: [] });
  await query.queryFn();
  expect(read.eq).toHaveBeenCalledWith('token_id', '42');
  expect(read.or).toHaveBeenCalledWith('status.eq.pending,id.eq.original');
  expect(read.or).toHaveBeenCalledWith(`target_seller.is.null,target_seller.ilike.${viewer}`);
  read.order.mockResolvedValueOnce({ error: new Error('offline') });
  await expect(query.queryFn()).rejects.toThrow('offline');
});

describe("the offer named in a notification", () => {
  const bid = { id: "original", token_id: "42", buyer_address: "buyer", target_seller: null, status: "pending" };
  const newer = { ...bid, id: "replacement" };

  it("keeps cached bids out until a fresh read succeeds", () => {
    const query = { data: [bid], isFetchedAfterMount: true, isError: false, isPlaceholderData: false };
    expect(verifiedRows({ ...query, isFetchedAfterMount: false })).toBeUndefined();
    expect(verifiedRows({ ...query, isError: true })).toBeUndefined();
    expect(verifiedRows({ ...query, isPlaceholderData: true })).toBeUndefined();
    expect(verifiedRows(query)).toEqual([bid]);
  });

  it("distinguishes withdrawal, expiration and an unsuccessful check", () => {
    const translate = (_key: string, options: { defaultValue: string }) => options.defaultValue;
    expect(offerNotice("withdrawn", translate)).toBe("This offer was withdrawn.");
    expect(offerNotice("expired", translate)).toBe("This offer expired.");
    expect(offerNotice("error", translate)).toContain("Could not verify");
  });

  it("never substitutes a current bid for an unidentified or missing one", () => {
    expect(incomingBook([newer], "42", viewer).state).toBe("unknown");
    expect(incomingBook([newer], "42", viewer, bid.id).state).toBe("unavailable");
    expect(incomingBook([newer, bid], "42", viewer, bid.id).state).toBe("open");
    expect(offerIdFrom({ id: bid.id, notificationId: bid.id, tokenId: 42 })).toBeUndefined();
    expect(offerIdFrom({ offerId: "bid&buy=1" })).toBeUndefined();
  });

  it("excludes closed bids while explaining an expired or withdrawn offer", () => {
    for (const [status, state] of [["expired", "expired"], ["withdrawn", "withdrawn"], ["cancelled", "withdrawn"], ["accepted", "unavailable"]]) {
      expect(incomingBook([newer, { ...bid, status }], "42", viewer, bid.id)).toEqual({ state, offers: [newer] });
    }
    const elapsed = { ...bid, expires_at: "2020-01-01T00:00:00Z" };
    expect(incomingBook([elapsed], "42", viewer, bid.id)).toEqual({ state: "expired", offers: [] });
  });

  it("does not reveal a different post, another recipient or a bid by the viewer", () => {
    for (const change of [{ token_id: "43" }, { target_seller: "someone-else" }, { buyer_address: viewer }]) {
      expect(incomingBook([{ ...bid, status: "withdrawn", ...change }], "42", viewer, bid.id))
        .toEqual({ state: "unavailable", offers: [] });
    }
  });
});
