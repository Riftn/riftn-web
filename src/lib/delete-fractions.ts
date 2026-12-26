/**
 * Delete a post's fractions for good, when one wallet holds all 1,000.
 *
 * Deleting goes to the burn address (see market/burn), so everything that
 * could still need the fractions is checked first: an unfinished sale stops
 * it, and open listings come down before anything is sent. A read that fails
 * stops it too, since nothing here can be undone. App twin: riftn-mobile
 * libs/delete-fractions.ts.
 */
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { fetchEditions } from '@/lib/api/dehub/collect';
import { DEHUB_CONTRACTS, getFractionBalance, TOTAL_FRACTIONS } from '@/lib/api/token-holders';
import { ownershipKind } from '@/lib/ownership-kind';

export interface WholePost {
  tokenId: string;
  chainId: number;
}

export type DeleteFractionsProblem = 'owed' | 'not-all' | 'wallet' | 'unread';

export class DeleteFractionsError extends Error {
  constructor(readonly problem: DeleteFractionsProblem) {
    super(`Fractions not deleted: ${problem}`);
  }
}

/** The post as this wallet can delete it: every fraction held here. Null when not. */
export async function wholePostOf(wallet: string, tokenId: string): Promise<WholePost | null> {
  const edition = (await fetchEditions([tokenId])).items?.[tokenId];
  if (!edition?.minted || !edition.chainId || ownershipKind(null, edition) !== 'fraction') return null;
  const balance = await getFractionBalance(wallet, tokenId, edition.chainId);
  return balance !== null && balance >= TOTAL_FRACTIONS ? { tokenId, chainId: edition.chainId } : null;
}

/**
 * How many this wallet can delete. Throws unless it is the one that signs, owes
 * none to a buyer, and holds all of them (any at all when `part` is fine).
 */
export async function checkDeletable(wallet: string, post: WholePost, part = false): Promise<number> {
  const { walletAddress } = await import('@/lib/market/market');
  const signer = await walletAddress();
  if (signer !== wallet.toLowerCase()) throw new DeleteFractionsError('wallet');
  const [balance, owed] = await Promise.all([
    getFractionBalance(wallet, post.tokenId, post.chainId),
    supabase
      .from('fraction_trades')
      .select('id')
      .eq('token_id', post.tokenId)
      .eq('chain_id', post.chainId)
      .eq('status', 'awaiting_delivery')
      .ilike('seller_address', wallet)
      .limit(1),
  ]);
  if (balance === null || owed.error) throw new DeleteFractionsError('unread');
  if (balance < (part ? 1 : TOTAL_FRACTIONS)) throw new DeleteFractionsError('not-all');
  if (owed.data?.length) throw new DeleteFractionsError('owed');
  return part ? balance : TOTAL_FRACTIONS;
}

/** Take the listings down, then burn every fraction (with `part`, every one held here). Resolves once it is on-chain. */
export async function deleteFractions(wallet: string, post: WholePost, part = false): Promise<void> {
  const amount = await checkDeletable(wallet, post, part);
  const { error } = await withWalletHeader(
    supabase
      .from('fraction_listings')
      .update({ status: 'cancelled' })
      .eq('token_id', post.tokenId)
      .eq('chain_id', post.chainId)
      .eq('status', 'active')
      .ilike('seller_address', wallet),
    wallet,
  );
  if (error) throw new DeleteFractionsError('unread');
  const { burnNft } = await import('@/lib/market/burn');
  const sent = await burnNft(
    { chainId: post.chainId, contract: DEHUB_CONTRACTS[post.chainId], tokenId: post.tokenId, standard: 'erc1155' },
    wallet,
    BigInt(amount),
  );
  const mined = await sent.wait(1);
  if (mined.status !== 1) throw new Error('The transaction failed');
}
