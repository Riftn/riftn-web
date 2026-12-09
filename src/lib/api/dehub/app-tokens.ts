import { apiCall } from './core';

/**
 * App tokens: DHB held as a balance on Riftn instead of on a chain. Everyone
 * opened with the DHB they held and staked at launch; after that only in-app
 * moves change it. Sending one never touches a chain.
 */

export interface AppTokensConfig {
  enabled: boolean;
  symbol: string;
  deposits: boolean;
  staking?: boolean;
}

export interface AppTokenPerson {
  address: string;
  username?: string;
  displayName?: string;
  avatarImageUrl?: string;
}

export interface AppTokenEntry {
  kind: 'opening' | 'send' | 'receive' | 'spend' | 'refund' | 'deposit' | 'adjust' | 'reward' | 'stake' | 'unstake';
  /** Signed decimal string: "-12.5" left, "12.5" arrived. */
  amount: string;
  purpose?: string;
  note?: string;
  counterparty?: AppTokenPerson;
  at: string;
}

export interface AppTokensAccount {
  symbol: string;
  balance: string;
  staked?: string;
  entries: AppTokenEntry[];
}

export interface AppTokenStakingStats {
  symbol: string;
  /** Decimal string, everyone's staked tokens. */
  totalStaked: string;
  stakers: number;
}

export function getAppTokenStakingStats(): Promise<AppTokenStakingStats> {
  return apiCall<AppTokenStakingStats>('/api/app-tokens/staking/stats');
}

export interface AppTokenStakeRequest {
  direction: 'stake' | 'unstake';
  amount: string;
  key: string;
}

export interface AppTokenStakeResult {
  ok: true;
  balance: string;
  staked: string;
}

export function moveAppTokenStake(input: AppTokenStakeRequest): Promise<AppTokenStakeResult> {
  return apiCall('/api/app-tokens/staking', { method: 'POST', body: { ...input }, requiresAuth: true });
}

export function getAppTokensConfig(): Promise<AppTokensConfig> {
  return apiCall<AppTokensConfig>('/api/app-tokens/config');
}

export function getMyAppTokens(): Promise<AppTokensAccount> {
  return apiCall<AppTokensAccount>('/api/app-tokens/me', { requiresAuth: true });
}

/** What the signed-in affiliate has been paid from their invites' fees (20% direct, 5% secondary). */
export interface AffiliateTokenEarnings {
  symbol: string;
  l1: string;
  l2: string;
  total: string;
  l1UsdCents: number;
  l2UsdCents: number;
}

export function getMyAffiliateEarnings(): Promise<AffiliateTokenEarnings> {
  return apiCall<AffiliateTokenEarnings>('/api/app-tokens/affiliate-earnings', { requiresAuth: true });
}

export function getMyRiftTipCredits(): Promise<{ balance: number; received: number }> {
  return apiCall('/api/rift-tip-credits/wallet', { requiresAuth: true });
}

export function findAppTokenRecipient(to: string): Promise<AppTokenPerson> {
  return apiCall<AppTokenPerson>('/api/app-tokens/recipient', { params: { to }, requiresAuth: true });
}

/**
 * `key` is made once per send attempt and reused on a retry, so a retried
 * request can never send twice.
 */
export function sendAppTokens(input: {
  to: string; amount: string; key: string; purpose?: string; ref?: string; note?: string;
}): Promise<{ ok: true; balance: string; to: AppTokenPerson }> {
  return apiCall('/api/app-tokens/send', { method: 'POST', body: input, requiresAuth: true });
}

/**
 * Tip a post, a comment or a profile from the app balance. The server picks
 * who is paid (post creator, comment author); `to` only counts for a profile
 * tip. Same `key` on a retry, so a tip is never paid twice.
 */
export function tipWithAppTokens(input: {
  tokenId?: string; commentId?: string; to?: string; amount: string; key: string;
}): Promise<{ ok: true; balance: string; amount: string; to: string; receipt: string }> {
  return apiCall('/api/app-tokens/tip', { method: 'POST', body: input, requiresAuth: true });
}

/**
 * Unlock a pay-per-view post with RIFT from the app balance. The server reads
 * the price and creator from the post and charges one viewer once per post.
 */
export function payPpvWithAppTokens(tokenId: string): Promise<{
  ok: true; unlocked: true; tokenId: number; balance: string; amount?: string; already?: boolean;
}> {
  return apiCall('/api/app-tokens/ppv', { method: 'POST', body: { tokenId }, requiresAuth: true });
}

/**
 * Hold a post's bounty from the app balance. The server reads the reward and
 * the number of viewers and commenters from the post and charges once.
 */
export function fundBountyWithAppTokens(tokenId: string): Promise<{
  ok: true; tokenId: number; already: boolean; perPerson: string; viewers: number; commenters: number; amount: string; balance: string;
}> {
  return apiCall('/api/app-tokens/bounty', { method: 'POST', body: { tokenId }, requiresAuth: true });
}

export interface AppBountySlot { seats: number; paid: number; mine: boolean }
export interface AppBountyStatus {
  tokenId: number; perPerson: number; endsAt: string; ended: boolean; viewer: AppBountySlot; commentor: AppBountySlot;
}

/** How much of a post's in-app bounty is paid out, and whether the signed-in person got theirs. */
export function getAppBountyStatus(tokenId: string, signedIn: boolean): Promise<AppBountyStatus> {
  return signedIn
    ? apiCall(`/api/app-tokens/bounty/${encodeURIComponent(tokenId)}/me`, { requiresAuth: true })
    : apiCall(`/api/app-tokens/bounty/${encodeURIComponent(tokenId)}`);
}

/** A DHB number as the exact decimal string the server reads (up to 6 decimals). */
export function toTokenAmount(value: number): string {
  return (Math.floor(value * 1e6) / 1e6).toFixed(6).replace(/\.?0+$/, '');
}

export function newAppTokenKey(): string {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
