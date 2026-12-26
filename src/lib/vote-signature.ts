/**
 * Signs a governance or DAO treasury vote with the voter's wallet.
 *
 * - Built-in wallet: opens the unlock sheet when it is locked, then signs as
 *   the smart account, the same way sign-in does.
 * - Own wallet (MetaMask and others): the wallet asks.
 *
 * Signing is free. The server refuses a vote without it.
 */
import { voteMessage, type SignedVote } from '../../supabase/functions/_shared/vote-message';

export async function signVote(vote: Omit<SignedVote, 'signedAt'>): Promise<{ signature: string; signedAt: string }> {
  const { getActiveProvider } = await import('@/lib/contracts/aa-utils');
  const { signAsAccount } = await import('@/lib/follow-graph');
  // Raises the unlock sheet, or throws when the wrong wallet is connected.
  const { isWeb3Auth } = await getActiveProvider(8453);
  const signedAt = new Date().toISOString();
  const signature = await signAsAccount(voteMessage({ ...vote, signedAt }), vote.wallet.toLowerCase(), isWeb3Auth);
  return { signature, signedAt };
}
