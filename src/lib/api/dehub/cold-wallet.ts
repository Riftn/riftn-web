/**
 * The outside wallet linked to an account, and getting a lost account back.
 * The server hands out the exact text to sign and makes every decision.
 */
export interface ColdWalletStatus {
  wallet: string | null;
  linkedAt: string | null;
  recovery: { enabled: boolean; usableFrom: string | null };
  /** Someone is getting THIS account back. */
  incoming: { startedAt: string; readyAt: string } | null;
  /** The account this one is getting back. */
  outgoing: { username: string | null; readyAt: string; expiresAt: string; ready: boolean } | null;
}

export type ColdWalletPurpose = 'link' | 'recovery-setup' | 'recover' | 'count';
export interface ColdWalletChallenge { challengeId: string; wallet: string; message: string; expiresAt: string }
export interface ColdWalletProof { challengeId: string; signature: string }
export interface TwoFactorProof { twoFactorCode?: string; twoFactorBackupCode?: string }

async function call<T>(path: string, method: 'GET' | 'POST' | 'DELETE', body?: object): Promise<T> {
  const { apiCall } = await import('./core');
  return apiCall<T>(`/api/cold-wallet${path}`, { method, requiresAuth: true, body: body as Record<string, unknown> | undefined });
}

export const getColdWallet = () => call<ColdWalletStatus>('', 'GET');
export const coldWalletChallenge = (input: { purpose: ColdWalletPurpose; wallet?: string; username?: string }) =>
  call<ColdWalletChallenge>('/challenge', 'POST', input);
export const linkColdWallet = (proof: ColdWalletProof) => call<ColdWalletStatus>('/link', 'POST', proof);
export const unlinkColdWallet = () => call<ColdWalletStatus>('', 'DELETE');
export const enableRecovery = (proof: ColdWalletProof & TwoFactorProof) =>
  call<ColdWalletStatus & { code: string }>('/recovery', 'POST', proof);
export const disableRecovery = () => call<ColdWalletStatus>('/recovery', 'DELETE');
export const startRecovery = (proof: ColdWalletProof & TwoFactorProof & { code: string }) =>
  call<ColdWalletStatus>('/recovery/start', 'POST', proof);
export const cancelRecovery = () => call<ColdWalletStatus>('/recovery/cancel', 'POST', {});
export const finishRecovery = (twoFactor: TwoFactorProof = {}) =>
  call<{ address: string; username: string | null }>('/recovery/finish', 'POST', twoFactor);
