/**
 * Burn an NFT: send it to the dead address (0x…dEaD), where nobody holds the
 * key, so it leaves the wallet for good. Works for any ERC-721 or ERC-1155 the
 * wallet holds on a chain Riftn signs on, spam drops included.
 *
 * ERC-1155 always goes through safeBatchTransferFrom: Riftn's own post
 * collection miscounts single safeTransferFrom calls (see fraction-transfer),
 * and a one-item batch is standard on every other 1155 too. ERC-721 uses
 * plain transferFrom: the dead address has no code, so no receiver hook runs.
 *
 * The call only touches the NFT's own contract with our own calldata, and
 * grants nothing, so a spam contract can't use it to reach the wallet.
 */
import { Interface } from 'ethers';
import { writeContractAA, type AAWriteResult } from '@/lib/contracts/aa-utils';

export const BURN_ADDRESS = '0x000000000000000000000000000000000000dEaD';

const NFT_BURN_IFACE = new Interface([
  'function transferFrom(address from, address to, uint256 tokenId)',
  'function safeBatchTransferFrom(address from, address to, uint256[] ids, uint256[] amounts, bytes data)',
]);

export interface BurnTarget {
  chainId: number;
  contract: string;
  tokenId: string;
  standard: 'erc721' | 'erc1155';
}

/** The call a burn sends, kept apart so it can be checked without a wallet. */
export function burnCall(t: BurnTarget, from: string, amount: bigint): { functionName: string; args: unknown[] } {
  if (!/^0x[0-9a-fA-F]{40}$/.test(from)) throw new Error('No wallet to burn from');
  if (t.standard === 'erc1155') {
    if (amount <= 0n) throw new Error('Nothing to burn');
    return { functionName: 'safeBatchTransferFrom', args: [from, BURN_ADDRESS, [BigInt(t.tokenId)], [amount], '0x'] };
  }
  return { functionName: 'transferFrom', args: [from, BURN_ADDRESS, BigInt(t.tokenId)] };
}

export function encodeBurn(t: BurnTarget, from: string, amount: bigint): string {
  const { functionName, args } = burnCall(t, from, amount);
  return NFT_BURN_IFACE.encodeFunctionData(functionName, args);
}

/** Burn `amount` copies (always 1 for ERC-721) held by `from`. */
export function burnNft(t: BurnTarget, from: string, amount: bigint): Promise<AAWriteResult> {
  const { functionName, args } = burnCall(t, from, amount);
  return writeContractAA(t.contract, NFT_BURN_IFACE, functionName, args, { context: 'burn this NFT', chainId: t.chainId });
}
