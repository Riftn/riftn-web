import type { ColdWalletProof } from './cold-wallet';

/**
 * Outside wallets that share this profile's Token balance, and count for its
 * leaderboard place and badge.
 */
export type LinkedWalletState = 'waiting' | 'counting' | 'has_account' | 'copied' | 'not_allowed';
export interface LinkedWallet { wallet: string; tokens: number; countsFrom: string; state: LinkedWalletState; shared?: boolean }
export interface LinkedWallets {
  limit: number;
  waitDays: number;
  cooldownDays: number;
  /** The Tokens every wallet here shows and spends. `total` also counts what only the badge does. */
  balance?: number;
  own: number;
  total: number;
  wallets: LinkedWallet[];
  /** The cold wallet already linked to this account, when it can be added without signing again. */
  coldWallet: string | null;
}

async function call(path: string, method: 'GET' | 'POST' | 'DELETE', body?: object): Promise<LinkedWallets> {
  const { apiCall } = await import('./core');
  return apiCall<LinkedWallets>(`/api/linked-wallets${path}`, { method, requiresAuth: true, body: body as Record<string, unknown> | undefined });
}

export const getLinkedWallets = () => call('', 'GET');
export const addLinkedWallet = (proof: ColdWalletProof | { coldWallet: true }) => call('', 'POST', proof);
export const removeLinkedWallet = (wallet: string) => call(`/${wallet}`, 'DELETE');
