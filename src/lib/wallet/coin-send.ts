/**
 * Rules for sending a coin the person already holds to anyone.
 *
 * Riftn takes nothing from these: the full amount goes to the other wallet in
 * one plain transfer. Only the network's own fee applies, and only where the
 * wallet pays it itself.
 */
import { isAddress, parseUnits, formatUnits, ZeroAddress } from 'ethers';
import { ARC_CHAIN_ID } from '@/lib/chains/arc';
import { paysOwnGas } from '@/lib/chains/own-gas';
import { isSolanaChainId } from '@/lib/chains/solana';
import { isValidSolanaAddress } from '@/lib/solana/wallet';
import { SOL_TRANSFER_FEE } from '@/lib/solana/send';
import { BNB_CHAIN_ID } from '@/lib/contracts/dhb-token';
import { walletRpc } from '@/lib/wallet/rpc';
import type { ChainId } from '@/components/app/ChainSelector';
import type { WalletToken } from '@/lib/wallet/tokens';

/** Digits with one decimal mark, no finer than the coin itself goes. */
export function cleanAmount(raw: string, decimals: number): string {
  const [whole, ...rest] = raw.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
  if (!rest.length) return whole;
  return decimals > 0 ? `${whole || '0'}.${rest.join('').slice(0, decimals)}` : whole;
}

export function amountUnits(amount: string, decimals: number): bigint | null {
  try {
    const units = parseUnits(amount, decimals);
    return units > 0n ? units : null;
  } catch { return null; }
}

export type RecipientProblem = 'invalid' | 'self' | 'coin';

/** Why coins must not go to this address, or null when it is fine. */
export function recipientProblem(to: string, coin: Pick<WalletToken, 'chainId' | 'address'>, own: string | null | undefined): RecipientProblem | null {
  if (isSolanaChainId(coin.chainId)) {
    if (!isValidSolanaAddress(to)) return 'invalid';
    if (to === own) return 'self';
    return to === coin.address ? 'coin' : null;
  }
  // isAddress also checks the capital letters, which catches a mistyped one.
  if (!/^0x/i.test(to) || !isAddress(to) || to.toLowerCase() === ZeroAddress) return 'invalid';
  if (to.toLowerCase() === own?.toLowerCase()) return 'self';
  // The coin's own contract: the classic way to lose a balance for good.
  return to.toLowerCase() === coin.address.toLowerCase() ? 'coin' : null;
}

/** Whether Riftn's gas sponsor pays the network for this send. */
export function networkFeeCovered(chainId: number, builtInWallet: boolean): boolean {
  return builtInWallet && chainId !== ARC_CHAIN_ID && !paysOwnGas(chainId) && !isSolanaChainId(chainId);
}

/** The coin a network charges its fee in. */
export function networkFeeSymbol(chainId: number): string {
  if (isSolanaChainId(chainId)) return 'SOL';
  return chainId === BNB_CHAIN_ID ? 'BNB' : chainId === ARC_CHAIN_ID ? 'USDC' : 'ETH';
}

/** Everything that can leave the wallet, keeping back the network fee when the coin itself pays it. */
export async function maxSendable(coin: WalletToken, builtInWallet: boolean): Promise<string> {
  let units = coin.balance;
  if (coin.isNative && !networkFeeCovered(coin.chainId, builtInWallet)) {
    let fee = SOL_TRANSFER_FEE;
    if (!isSolanaChainId(coin.chainId)) {
      const gasPrice = BigInt(await walletRpc(coin.chainId as ChainId, 'eth_gasPrice', []));
      // A plain transfer is 21,000 gas. A smart account's own is far heavier,
      // and rollups add a data charge, so both keep a margin.
      fee = gasPrice * (builtInWallet ? 900_000n : 63_000n);
    }
    units = units > fee ? units - fee : 0n;
  }
  return formatUnits(units, coin.decimals).replace(/\.0$/, '');
}
