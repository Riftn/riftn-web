/**
 * Earned NFTs: a creator gives an NFT to people who join their group, like a
 * post or buy a product. Claims are minted on BNB by the server, which pays
 * the gas. Backend: riftn-backend src/earn-nft.
 */
import { apiCall, authedUpload, getAuthToken } from './core';
import { ensureWalletSession } from '@/lib/wallet-session';

/** jackpot_* are Riftn's own event NFTs: given by the server, never made or claimed here. */
export type EarnAction = 'join_community' | 'like_post' | 'buy_product' | 'jackpot_win' | 'jackpot_entry';

export interface EarnClaim {
  status: 'pending' | 'minted' | 'failed';
  txHash: string | null;
  txUrl: string | null;
}

export interface EarnNft {
  id: string;
  creator: string;
  creatorName: string | null;
  creatorAvatar: string | null;
  name: string;
  description: string;
  image: string | null;
  copies: number;
  claimed: number;
  left: number;
  action: EarnAction;
  targetId: string;
  targetName: string;
  targetImage: string | null;
  targetLink: string;
  chainId: number;
  contract: string | null;
  tokenId: string | null;
  status: 'open' | 'ended';
  createdAt: string;
  claim: EarnClaim | null;
}

export interface ClaimResult {
  id: string;
  status: EarnClaim['status'];
  txHash: string | null;
  txUrl: string | null;
  contract: string | null;
  tokenId: string | null;
  error: string | null;
}

/** Most copies one earned NFT can give out. */
export const MAX_EARN_COPIES = 1_000_000;

/** Group and shop checks read Supabase under your own signed session. */
async function sessionToken(wallet: string): Promise<string | undefined> {
  try {
    return (await ensureWalletSession(wallet.toLowerCase()))?.token ?? undefined;
  } catch {
    return undefined;
  }
}

export const fetchEarnNfts = (params: { action?: EarnAction; targetId?: string; creator?: string; before?: string; limit?: number } = {}) =>
  apiCall<{ items: EarnNft[] }>('/api/earn-nfts', {
    params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])),
    requiresAuth: !!getAuthToken(),
  });

export const fetchClaimedEarnNfts = () => apiCall<{ items: EarnNft[] }>('/api/earn-nfts/claimed', { requiresAuth: true });

export async function fetchEarnEligibility(ids: string[], wallet: string) {
  if (!ids.length) return { items: {} as Record<string, boolean> };
  return apiCall<{ items: Record<string, boolean> }>('/api/earn-nfts/eligibility', {
    method: 'POST',
    body: { ids, walletSession: await sessionToken(wallet) },
    requiresAuth: true,
  });
}

export async function claimEarnNft(id: string, wallet: string) {
  return apiCall<ClaimResult>(`/api/earn-nfts/${id}/claim`, {
    method: 'POST',
    body: { walletSession: await sessionToken(wallet) },
    requiresAuth: true,
  });
}

export const endEarnNft = (id: string) => apiCall<{ id: string; status: 'ended' }>(`/api/earn-nfts/${id}/end`, { method: 'POST', requiresAuth: true });

export async function createEarnNft(input: {
  file: File;
  name: string;
  description: string;
  copies: number;
  royaltyBps: number;
  action: EarnAction;
  targetId: string;
  wallet: string;
}) {
  const form = new FormData();
  form.append('file', input.file, input.file.name);
  form.append('name', input.name);
  form.append('description', input.description);
  form.append('copies', String(input.copies));
  form.append('royaltyBps', String(input.royaltyBps));
  form.append('action', input.action);
  form.append('targetId', input.targetId);
  const session = await sessionToken(input.wallet);
  if (session) form.append('walletSession', session);
  return authedUpload<EarnNft>('/api/earn-nfts', form);
}
