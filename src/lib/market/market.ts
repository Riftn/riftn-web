/**
 * NFT market: API calls and wallet steps.
 *
 * Reads go to api.dehub.io /api/market. Writes are wallet actions: approve,
 * sign an order, fill or cancel on Seaport. Every wallet step goes through the
 * shared AA-aware helpers so the Riftn smart wallet and external wallets both
 * work, on whichever chain the NFT lives on.
 */

import { signTypedData, getAccount } from '@wagmi/core';
import { Interface } from 'ethers';
import { apiCall } from '@/lib/api/dehub/core';
import { wagmiConfig } from '@/lib/wagmi';
import { isSmartWalletSession } from '@/lib/connection-source';
import {
  approveERC20,
  ensureSignerOnChain,
  getActiveProvider,
  getERC20Allowance,
  getERC20Balance,
  getWalletAddress,
  readContract,
  writeContractAA,
} from '@/lib/contracts/aa-utils';
import type { ChainId } from '@/components/app/ChainSelector';
import {
  NFT_IFACE,
  SEAPORT_ADDRESS,
  SEAPORT_IFACE,
  SEAPORT_TYPES,
  seaportDomain,
  typedDataJson,
  toOrderParameters,
  nativeValue,
  fillerTokenSpend,
  type OrderComponents,
} from './seaport';
import type { MarketOrder, OpenSeaListing } from './market-data';

export * from './market-data';

export const syncOrder = (orderHash: string, txHash?: string) =>
  apiCall<{ order: MarketOrder }>(`/api/market/orders/${orderHash}/sync`, { method: 'POST', body: txHash ? { txHash } : {} });

// ─── Wallet steps ────────────────────────────────────────────────────────

export async function counterOf(address: string, chainId: number): Promise<string> {
  const counter = await readContract<bigint>(SEAPORT_ADDRESS, SEAPORT_IFACE, 'getCounter', [address], chainId as ChainId);
  return counter.toString();
}

/** One-time per collection: let Seaport move this collection's NFTs when they sell. */
export async function ensureNftApproval(contract: string, owner: string, chainId: number) {
  const approved = await readContract<boolean>(contract, NFT_IFACE, 'isApprovedForAll', [owner, SEAPORT_ADDRESS], chainId as ChainId).catch(() => false);
  if (approved) return;
  const tx = await writeContractAA(contract, NFT_IFACE, 'setApprovalForAll', [SEAPORT_ADDRESS, true], {
    chainId,
    context: 'approve the market for this collection',
  });
  await tx.wait();
}

/** Make sure Seaport may take `amount` of `token` from `owner`. */
/**
 * Tops up the wrapped coin (WETH / WBNB / WPOL) from the plain coin when the
 * wallet holds less than an offer needs. Seaport offers must pay in a token.
 */
export async function ensureWrapped(token: string, owner: string, amount: bigint, chainId: number) {
  const held = BigInt((await getERC20Balance(token, owner, chainId as ChainId).catch(() => 0n)) as bigint | string | number);
  if (held >= amount) return;
  const tx = await writeContractAA(token, new Interface(['function deposit() payable']), 'deposit', [], {
    value: amount - held,
    context: 'wrap coin',
    chainId,
  });
  await tx.wait();
}

export async function ensureTokenAllowance(token: string, owner: string, amount: bigint, chainId: number) {
  const allowance = await getERC20Allowance(token, owner, SEAPORT_ADDRESS, chainId as ChainId).catch(() => 0n);
  if (BigInt(allowance as bigint | string | number) >= amount) return;
  const tx = await approveERC20(token, SEAPORT_ADDRESS, amount, chainId as ChainId);
  await tx.wait();
}

export async function signOrder(components: OrderComponents, chainId: number): Promise<string> {
  await ensureSignerOnChain(chainId as ChainId);
  if (isSmartWalletSession()) {
    const { provider } = await getActiveProvider(chainId);
    const [from] = (await provider.request({ method: 'eth_accounts' })) as string[];
    return (await provider.request({ method: 'eth_signTypedData_v4', params: [from, typedDataJson(components, chainId)] })) as string;
  }
  const account = getAccount(wagmiConfig);
  return signTypedData(wagmiConfig, {
    account: account.address,
    domain: { ...seaportDomain(chainId), verifyingContract: SEAPORT_ADDRESS as `0x${string}` },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- viem's typed-data generics cannot see the runtime type table
    types: SEAPORT_TYPES as any,
    primaryType: 'OrderComponents',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see above
    message: components as any,
  });
}

export async function walletAddress(): Promise<string> {
  return (await getWalletAddress()).toLowerCase();
}

/** Sign and post a listing or offer built by `build(counter)`. */
export async function postOrder(
  kind: 'listing' | 'offer',
  chainId: number,
  maker: string,
  build: (counter: string) => OrderComponents,
): Promise<MarketOrder> {
  const components = build(await counterOf(maker, chainId));
  const signature = await signOrder(components, chainId);
  const { order } = await apiCall<{ order: MarketOrder }>('/api/market/orders', {
    method: 'POST',
    requiresAuth: true,
    body: { kind, chainId, components, signature } as unknown as Record<string, unknown>,
  });
  return order;
}

/**
 * Fill an order: buy a listing, or accept an offer on an NFT you hold.
 * Handles the approvals first, then one Seaport transaction. A collection
 * offer is filled with the token you pick (`tokenId`).
 */
export async function fillOrder(order: MarketOrder, me: string, tokenId?: string): Promise<string> {
  const chainId = order.chainId;
  await ensureSignerOnChain(chainId as ChainId);
  if (order.kind === 'offer') await ensureNftApproval(order.contract, me, chainId);
  const spend = fillerTokenSpend(order.components, order.kind);
  if (spend && spend.amount > 0n) await ensureTokenAllowance(spend.token, me, spend.amount, chainId);
  const zero = '0x' + '0'.repeat(64);
  const context = order.kind === 'listing' ? 'buy this NFT' : 'accept this offer';
  const tx = order.isCollection
    ? await writeContractAA(
        SEAPORT_ADDRESS,
        SEAPORT_IFACE,
        'fulfillAdvancedOrder',
        [
          { parameters: toOrderParameters(order.components), numerator: 1, denominator: 1, signature: order.signature, extraData: '0x' },
          // side 1 = consideration: the NFT the offerer asked for, resolved to the token being sold.
          [{ orderIndex: 0, side: 1, index: 0, identifier: tokenId ?? '0', criteriaProof: [] }],
          zero,
          '0x' + '0'.repeat(40),
        ],
        { chainId, value: 0n, context },
      )
    : await writeContractAA(
        SEAPORT_ADDRESS,
        SEAPORT_IFACE,
        'fulfillOrder',
        [{ parameters: toOrderParameters(order.components), signature: order.signature }, zero],
        // A price-drop auction is sent at its start price; Seaport refunds the difference.
        { chainId, value: nativeValue(order.components), context },
      );
  const receipt = await tx.wait();
  if (receipt.status !== 1) throw new Error('The transaction failed');
  await syncOrder(order.orderHash, tx.hash).catch(() => undefined);
  return tx.hash;
}

/**
 * Buy several listings at once (the cart). One Seaport transaction for the
 * lot; a listing that sold in the meantime is skipped and its share of the
 * payment comes back. All listings must be on one chain and in one currency.
 */
export async function fillListings(orders: MarketOrder[], me: string, onConfirmed?: (count: number) => void): Promise<string> {
  if (!orders.length) throw new Error('Nothing to buy');
  const chainId = orders[0].chainId;
  if (orders.some((o) => o.kind !== 'listing' || o.chainId !== chainId || o.currency !== orders[0].currency)) {
    throw new Error('Pick listings on one chain, in one currency');
  }
  if (orders.length === 1) {
    const hash = await fillOrder(orders[0], me);
    onConfirmed?.(1);
    return hash;
  }
  await ensureSignerOnChain(chainId as ChainId);
  const value = orders.reduce((sum, o) => sum + nativeValue(o.components), 0n);
  let tokenSpend: { token: string; amount: bigint } | null = null;
  for (const o of orders) {
    const s = fillerTokenSpend(o.components, 'listing');
    if (s) tokenSpend = { token: s.token, amount: (tokenSpend?.amount ?? 0n) + s.amount };
  }
  if (tokenSpend && tokenSpend.amount > 0n) await ensureTokenAllowance(tokenSpend.token, me, tokenSpend.amount, chainId);
  // One fulfillment per item keeps each listing independent of the others.
  const offerFulfillments = orders.flatMap((o, i) => o.components.offer.map((_, j) => [{ orderIndex: i, itemIndex: j }]));
  const considerationFulfillments = orders.flatMap((o, i) => o.components.consideration.map((_, j) => [{ orderIndex: i, itemIndex: j }]));
  const tx = await writeContractAA(
    SEAPORT_ADDRESS,
    SEAPORT_IFACE,
    'fulfillAvailableOrders',
    [
      orders.map((o) => ({ parameters: toOrderParameters(o.components), signature: o.signature })),
      offerFulfillments,
      considerationFulfillments,
      '0x' + '0'.repeat(64),
      orders.length,
    ],
    { chainId, value, context: `buy ${orders.length} NFTs` },
  );
  const receipt = await tx.wait();
  if (receipt.status !== 1) throw new Error('The transaction failed');
  // Seaport can skip unavailable orders. Count only fills matched to this transaction.
  const synced = await Promise.all(orders.map(o => syncOrder(o.orderHash, tx.hash).catch(() => undefined)));
  const transaction = tx.hash.toLowerCase();
  const confirmed = synced.filter(result => transaction && result?.order.status === "filled"
    && result.order.fillTxHash?.toLowerCase() === transaction);
  onConfirmed?.(confirmed.length);
  return tx.hash;
}

/** Buy one OpenSea listing: OpenSea hands back the transaction, the wallet sends it. */
export async function buyOpenSea(l: OpenSeaListing, me: string): Promise<string> {
  await ensureSignerOnChain(l.chainId as ChainId);
  const tx = await apiCall<{ to: string; value: string; data: `0x${string}`; chainId: number }>('/api/market/opensea/fulfill', {
    method: 'POST',
    body: { chainId: l.chainId, orderHash: l.orderHash, protocolAddress: l.protocolAddress, fulfiller: me },
  });
  if (tx.chainId !== l.chainId || BigInt(tx.value) !== BigInt(l.price)) throw new Error('Listing changed. Refresh and review the price again.');
  if (tx.to.toLowerCase() !== l.protocolAddress.toLowerCase()) throw new Error('That listing cannot be bought here');
  const sent = await writeContractAA(tx.to, SEAPORT_IFACE, '', [], {
    chainId: l.chainId,
    value: BigInt(tx.value),
    calldata: tx.data,
    context: 'buy this NFT',
  });
  const receipt = await sent.wait();
  if (receipt.status !== 1) throw new Error('The transaction failed');
  return sent.hash;
}

/** Cancel on-chain, so a copy of the signed order can never be filled later. */
export async function cancelOrder(order: MarketOrder): Promise<string> {
  const tx = await writeContractAA(SEAPORT_ADDRESS, SEAPORT_IFACE, 'cancel', [[order.components]], {
    chainId: order.chainId,
    context: 'cancel this order',
  });
  const receipt = await tx.wait();
  if (receipt.status !== 1) throw new Error('The transaction failed');
  await syncOrder(order.orderHash, tx.hash).catch(() => undefined);
  return tx.hash;
}

