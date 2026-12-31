import { apiCall } from './core';

/**
 * Whole-post sales: all 1,000 fractions of a post sold as one lot for
 * tokens, at a fixed price or in an auction of 1, 3 or 7 days with an
 * optional Buy now. Bids are held until the seller sends the fractions; the
 * one outbid gets their tokens back at once.
 */
export interface WholeSale {
  id: string;
  tokenId: string;
  chainId: number;
  seller: string;
  mode: 'fixed' | 'auction';
  startPrice: string | null;
  buyNowPrice: string | null;
  days: number;
  endsAt: string | null;
  status: 'live' | 'won' | 'paid' | 'expired' | 'cancelled' | 'refunded';
  bidCount: number;
  topBid: string | null;
  topBidder: string | null;
  minNextBid: string | null;
  winner: string | null;
  winPrice: string | null;
  wonAt: string | null;
  deliverBy: string | null;
  paidAt: string | null;
  post: { title?: string; imageUrl?: string; creatorUsername?: string; postType?: string } | null;
  createdAt: string;
  bids: { bidder: string; amount: string; buyNow: boolean; at: string }[];
}

export function listWholeSales(params: { status?: 'live' | 'open' | 'all'; tokenId?: string; seller?: string } = {}): Promise<{ sales: WholeSale[] }> {
  return apiCall('/api/fraction-sales', { params: { status: params.status ?? 'live', tokenId: params.tokenId, seller: params.seller } });
}

export function getWholeSale(id: string): Promise<{ sale: WholeSale }> {
  return apiCall(`/api/fraction-sales/${encodeURIComponent(id)}`);
}

export function createWholeSale(body: {
  tokenId: string; chainId?: number; startPrice?: string; buyNowPrice?: string; days: 1 | 3 | 7;
  post?: { title?: string; imageUrl?: string; creatorUsername?: string; postType?: string };
}): Promise<{ ok: true; sale: WholeSale }> {
  return apiCall('/api/fraction-sales', { method: 'POST', body, requiresAuth: true });
}

export function bidWholeSale(id: string, body: { amount?: string; buyNow?: boolean }): Promise<{
  ok: true; won: boolean; amount: string; sale: WholeSale; balance: string;
}> {
  return apiCall(`/api/fraction-sales/${encodeURIComponent(id)}/bid`, { method: 'POST', body, requiresAuth: true });
}

export function cancelWholeSale(id: string): Promise<{ ok: true; sale: WholeSale }> {
  return apiCall(`/api/fraction-sales/${encodeURIComponent(id)}/cancel`, { method: 'POST', requiresAuth: true });
}

export function checkWholeSale(id: string): Promise<{ ok: true; status: string; held: number | null }> {
  return apiCall(`/api/fraction-sales/${encodeURIComponent(id)}/check`, { method: 'POST', requiresAuth: true });
}
