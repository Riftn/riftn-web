/**
 * Wallet Send Functions
 * =====================
 * Handles sending native tokens and ERC-20 tokens using the AA utility.
 */

import { Interface, parseUnits } from 'ethers';
import { writeContractAA, getActiveProvider, ensureSignerOnChain, type AAWriteResult } from '@/lib/contracts/aa-utils';
import { sendTransaction, waitForTransactionReceipt } from '@wagmi/core';
import { wagmiConfig } from '@/lib/wagmi';
import { initChainRpcUrls, BASE_CHAIN_ID } from '@/lib/contracts/dhb-token';
import type { ChainId } from '@/components/app/ChainSelector';
import { translateCopy as _translateCopy } from '@/i18n/copy';

/**
 * Send native token (ETH / BNB) to an address
 */
export async function sendNativeToken(
  to: string,
  amount: string,
  decimals: number = 18,
  chainId?: ChainId
): Promise<AAWriteResult> {
  await initChainRpcUrls();
  const value = parseUnits(amount, decimals);
  await ensureSignerOnChain(chainId ?? BASE_CHAIN_ID);
  const { provider: web3authProvider } = await getActiveProvider(chainId);
  if (web3authProvider) {
    const [fromAddress] = await web3authProvider.request({ method: 'eth_accounts' }) as string[];
    // Web3Auth path
    const txHash = await web3authProvider.request({
      method: 'eth_sendTransaction',
      params: [{
        from: fromAddress,
        to,
        value: `0x${value.toString(16)}`,
      }],
    }) as string;

    return {
      hash: txHash,
      wait: async () => {
        // Poll for receipt
        for (let i = 0; i < 60; i++) {
          try {
            const receipt = await web3authProvider.request({
              method: 'eth_getTransactionReceipt',
              params: [txHash],
            }) as any;
            if (receipt) {
              return { status: receipt.status === '0x1' ? 1 : 0, hash: receipt.transactionHash };
            }
          } catch { /* not ready */ }
          await new Promise(r => setTimeout(r, 2000));
        }
        throw new Error(_translateCopy('copy.13d9c342073e', { defaultValue: 'Transaction not confirmed' }));
      },
    };
  }

  // Wagmi path
  const txHash = await sendTransaction(wagmiConfig, {
    to: to as `0x${string}`,
    value: BigInt(value.toString()),
    chainId: (chainId ?? BASE_CHAIN_ID) as any,
  });

  return {
    hash: txHash,
    wait: async () => {
      const receipt = await waitForTransactionReceipt(wagmiConfig, {
        hash: txHash as `0x${string}`,
        chainId: (chainId ?? BASE_CHAIN_ID) as any,
      });
      return { status: receipt.status === 'success' ? 1 : 0, hash: receipt.transactionHash };
    },
  };
}

/**
 * Send ERC-20 tokens
 */
export async function sendERC20Token(
  tokenAddress: string,
  to: string,
  amount: string,
  decimals: number = 18,
  chainId?: ChainId
): Promise<AAWriteResult> {
  await initChainRpcUrls();
  const erc20Interface = new Interface([
    'function transfer(address to, uint256 amount) returns (bool)',
  ]);

  const value = parseUnits(amount, decimals);

  return writeContractAA(
    tokenAddress,
    erc20Interface,
    'transfer',
    [to, value],
    { context: 'token transfer', chainId }
  );
}

/**
 * Send SOL or any SPL coin from the Solana wallet that holds it: Riftn's own
 * derived one, or the linked Phantom. `from` is the address the balance was
 * read at, so a different connected wallet is refused instead of spent from.
 */
export async function sendSolanaCoin(input: {
  from: string; to: string; mint: string | null; units: bigint; decimals: number;
}): Promise<{ hash: string; landed: Promise<boolean | null> }> {
  const [{ Connection, SendTransactionError }, { solanaRpcUrl }, { buildSolanaSend, solanaSendLanded }, { isSmartWalletSession }, { base58Encode }] = await Promise.all([
    import('@solana/web3.js'), import('@/lib/chains/solana'), import('@/lib/solana/send'), import('@/lib/connection-source'), import('@/lib/solana/base58'),
  ]);
  const embedded = isSmartWalletSession();
  const wallet = embedded ? await import('@/lib/smart-wallet') : null;
  const phantom = embedded ? null : await import('@/lib/solana/wallet');
  const signer = wallet ? await wallet.getDerivedSolanaAddress() : await phantom!.connectSolanaWallet();
  if (signer !== input.from) {
    throw new Error(_translateCopy('wallet.solanaOtherWallet', { defaultValue: 'This balance is in a different Solana wallet. Connect that wallet to send it.' }));
  }
  const connection = new Connection(solanaRpcUrl(), 'confirmed');
  const { transaction } = await buildSolanaSend(connection, input);
  const signed = wallet
    ? await wallet.signDerivedSolanaTransaction(transaction)
    : await phantom!.getSolanaProvider()!.signTransaction(transaction);
  const hash = base58Encode(signed.signature!);
  try {
    await connection.sendRawTransaction(signed.serialize(), { preflightCommitment: 'confirmed' });
  } catch (error) {
    // Refused by the network: nothing moved. A dropped connection says nothing
    // either way, so that one is looked up instead of offered as a retry.
    if (error instanceof SendTransactionError) throw error;
  }
  return { hash, landed: solanaSendLanded(connection, hash) };
}
