/**
 * Fraction trading cards: API reads and the wallet steps of a card trade.
 *
 * A trade is one card for one card with no money. The sender signs a Seaport
 * order offering their fractions of one post for the receiver's fractions of
 * another (riftn-backend src/cards/cards-rules.ts refuses anything else). The
 * receiver fills it, and Seaport moves both cards in the same transaction:
 * both change hands or neither does.
 */
import { ZeroAddress, ZeroHash, hexlify, randomBytes } from 'ethers';
import { apiCall } from '@/lib/api/dehub/core';
import { ensureSignerOnChain, writeContractAA } from '@/lib/contracts/aa-utils';
import { getChainConfig } from '@/lib/contracts/dhb-token';
import type { ChainId } from '@/components/app/ChainSelector';
import { counterOf, ensureNftApproval, signOrder } from '@/lib/market/market';
import { ItemType, SEAPORT_ADDRESS, SEAPORT_IFACE, toOrderParameters, type OrderComponents } from '@/lib/market/seaport';

export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface CardPerson {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
}

export interface TradingCardData {
  tokenId: string;
  chainId: number;
  balance: number;
  title: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  postType: string | null;
  creator: CardPerson;
  isCreator: boolean;
  supply: number;
  /** Fractions of the post out in the world (supply minus the creator's). */
  out: number;
  rarity: CardRarity | null;
}

export interface CardSetData {
  creator: CardPerson;
  chainId: number;
  size: number;
  held: number;
  complete: boolean;
  tokenIds: string[];
  missing: { tokenId: string; title: string | null; imageUrl: string | null; imageUrls: string[]; postType: string | null }[];
}

export interface CardBadge {
  creator: CardPerson;
  chainId: number;
  size: number;
  earnedAt: string;
}

export interface CardBinder {
  address: string;
  cards: TradingCardData[];
  sets: CardSetData[];
  badges: CardBadge[];
}

export interface TradeCard {
  tokenId: string;
  amount: number;
  title: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  postType: string | null;
  creator: CardPerson | null;
  gone: boolean;
}

export interface CardTrade {
  orderHash: string;
  chainId: number;
  direction: 'in' | 'out';
  status: 'open' | 'done' | 'declined' | 'cancelled' | 'expired';
  from: CardPerson;
  to: CardPerson;
  /** What the sender gives (the receiver gets it). */
  give: TradeCard;
  /** What the sender asks for (the receiver gives it). */
  get: TradeCard;
  endTime: string;
  createdAt: string;
  fillTxHash: string | null;
  components?: OrderComponents;
  signature?: string;
}

export const RARITY_ORDER: CardRarity[] = ['legendary', 'epic', 'rare', 'common'];

export const fetchCardBinder = (address: string) => apiCall<CardBinder>(`/api/cards/${address.toLowerCase()}`);

/** Just how many cards someone holds, for the profile tab badge. */
export const fetchCardCount = (address: string) => apiCall<{ address: string; count: number }>(`/api/cards/${address.toLowerCase()}/count`);

export const fetchCardTrades = () => apiCall<{ items: CardTrade[] }>('/api/cards/trades', { requiresAuth: true });

const DAY = 24 * 60 * 60;
/** Offers last a week. */
const TRADE_DAYS = 7;

function collectionFor(chainId: number): string {
  const address = getChainConfig(chainId as ChainId).streamCollection;
  if (!address) throw new Error('Cards are not available on this chain yet');
  return address.toLowerCase();
}

/** The order a card trade signs: my `give` card for their `get` card, sent back to me. */
export function buildCardSwap(args: {
  from: string;
  chainId: number;
  give: { tokenId: string; amount: number };
  get: { tokenId: string; amount: number };
  counter: string;
}): OrderComponents {
  const collection = collectionFor(args.chainId);
  const now = Math.floor(Date.now() / 1000);
  const from = args.from.toLowerCase();
  return {
    offerer: from,
    zone: ZeroAddress.toLowerCase(),
    offer: [
      {
        itemType: ItemType.ERC1155,
        token: collection,
        identifierOrCriteria: String(args.give.tokenId),
        startAmount: String(args.give.amount),
        endAmount: String(args.give.amount),
      },
    ],
    consideration: [
      {
        itemType: ItemType.ERC1155,
        token: collection,
        identifierOrCriteria: String(args.get.tokenId),
        startAmount: String(args.get.amount),
        endAmount: String(args.get.amount),
        recipient: from,
      },
    ],
    orderType: 0,
    startTime: String(now - 60),
    endTime: String(now + TRADE_DAYS * DAY),
    zoneHash: ZeroHash,
    salt: BigInt(hexlify(randomBytes(16))).toString(),
    conduitKey: ZeroHash,
    counter: args.counter,
  };
}

/**
 * Offer one of my cards for one of theirs. Lets Seaport move my cards once
 * (a one-time approval per collection), then signs; nothing moves until they
 * accept.
 */
export async function offerCardTrade(args: {
  me: string;
  to: string;
  chainId: number;
  give: { tokenId: string; amount: number };
  get: { tokenId: string; amount: number };
}): Promise<CardTrade> {
  const { me, chainId } = args;
  await ensureSignerOnChain(chainId as ChainId);
  await ensureNftApproval(collectionFor(chainId), me, chainId);
  const components = buildCardSwap({ from: me, chainId, give: args.give, get: args.get, counter: await counterOf(me, chainId) });
  const signature = await signOrder(components, chainId);
  const { trade } = await apiCall<{ trade: CardTrade }>('/api/cards/trades', {
    method: 'POST',
    requiresAuth: true,
    body: { chainId, to: args.to.toLowerCase(), components, signature } as unknown as Record<string, unknown>,
  });
  return trade;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Tell the server the trade happened; it reads both cards back off the receipt. */
async function reportAccepted(orderHash: string, txHash: string) {
  for (let i = 0; i < 8; i++) {
    const r = await apiCall<{ status?: string; pending?: boolean }>(`/api/cards/trades/${orderHash}/accept`, {
      method: 'POST',
      requiresAuth: true,
      body: { txHash },
    }).catch(() => ({ pending: true }));
    if (!r.pending) return;
    await pause(2500);
  }
}

/** Accept a trade offered to me: one Seaport transaction swaps both cards. */
export async function acceptCardTrade(trade: CardTrade, me: string): Promise<string> {
  if (!trade.components || !trade.signature) throw new Error('This trade is no longer open');
  const chainId = trade.chainId;
  await ensureSignerOnChain(chainId as ChainId);
  await ensureNftApproval(collectionFor(chainId), me, chainId);
  const tx = await writeContractAA(
    SEAPORT_ADDRESS,
    SEAPORT_IFACE,
    'fulfillOrder',
    [{ parameters: toOrderParameters(trade.components), signature: trade.signature }, ZeroHash],
    { chainId, value: 0n, context: 'swap these cards' },
  );
  const receipt = await tx.wait();
  if (receipt.status !== 1) throw new Error('The trade failed, nothing moved');
  await reportAccepted(trade.orderHash, tx.hash);
  return tx.hash;
}

export const declineCardTrade = (orderHash: string) =>
  apiCall<{ status: string }>(`/api/cards/trades/${orderHash}/decline`, { method: 'POST', requiresAuth: true, body: {} });

/**
 * Withdraw a trade I sent. Cancelled on Seaport first, so the signed offer can
 * never be filled later, then marked cancelled.
 */
export async function cancelCardTrade(trade: CardTrade): Promise<void> {
  if (trade.components && trade.status === 'open') {
    await ensureSignerOnChain(trade.chainId as ChainId);
    const tx = await writeContractAA(SEAPORT_ADDRESS, SEAPORT_IFACE, 'cancel', [[trade.components]], {
      chainId: trade.chainId,
      context: 'cancel this trade',
    });
    const receipt = await tx.wait();
    if (receipt.status !== 1) throw new Error('Could not cancel the trade');
  }
  await apiCall(`/api/cards/trades/${trade.orderHash}/cancel`, { method: 'POST', requiresAuth: true, body: {} });
}
