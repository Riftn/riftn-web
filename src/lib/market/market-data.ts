/**
 * What the NFT market shows: its chains, its lists and one NFT. Only questions
 * to the API, so a page that names a chain or draws a card does not carry the
 * wallet code (wagmi, ethers) that ./market needs to sign and send.
 */

import { apiCall } from '@/lib/api/dehub/core';
import { ROBINHOOD_EXPLORER_URL } from '@/lib/chains/robinhood';
import type { OrderComponents, FeeTerms } from './seaport';

export const MARKET_CHAINS = [56, 8453, 1, 4663, 137] as const;
export type MarketChainId = (typeof MARKET_CHAINS)[number];

export const CHAIN_LABEL: Record<number, string> = { 56: 'BNB', 8453: 'Base', 1: 'Ethereum', 4663: 'Robinhood', 137: 'Polygon' };
export const EXPLORER: Record<number, string> = {
  56: 'https://bscscan.com',
  8453: 'https://basescan.org',
  1: 'https://etherscan.io',
  4663: ROBINHOOD_EXPLORER_URL,
  137: 'https://polygonscan.com',
};

export interface MarketCurrency {
  address: string;
  symbol: string;
  decimals: number;
  feeBps: number;
  /** A wrapped coin (WETH, WBNB, WPOL): offers only, listings use the plain coin. */
  offerOnly?: boolean;
}

/** Listings are priced in the chain's own coin; never in DHB, whose transfers are paused. */
export function listingCurrencies(currencies: MarketCurrency[]): MarketCurrency[] {
  return currencies.filter((c) => !c.offerOnly && c.symbol.toUpperCase() !== 'DHB');
}

/** The token offers are made in on this chain (its wrapped coin), if any. */
export function offerCurrency(currencies: MarketCurrency[]): MarketCurrency | undefined {
  return currencies.find((c) => c.offerOnly);
}

/** Whether an order can be filled right now. Old DHB orders cannot. */
export function isBuyable(o: Pick<MarketOrder, 'currencySymbol'> & { buyable?: boolean }): boolean {
  return o.buyable !== false && String(o.currencySymbol ?? '').toUpperCase() !== 'DHB';
}

export interface MarketConfig {
  seaport: string;
  feeRecipient: string | null;
  maxRoyaltyBps: number;
  chains: { chainId: number; currencies: MarketCurrency[] }[];
}

export interface MarketOrder {
  orderHash: string;
  kind: 'listing' | 'offer';
  chainId: number;
  maker: string;
  contract: string;
  tokenId: string;
  standard: 'erc721' | 'erc1155';
  amount: string;
  currency: string;
  currencySymbol: string;
  currencyDecimals: number;
  price: string;
  fee: string;
  royalty: string;
  status: 'active' | 'unfillable' | 'filled' | 'cancelled' | 'expired';
  startTime: string;
  endTime: string;
  taker: string | null;
  fillTxHash: string | null;
  filledAt: string | null;
  nftName: string | null;
  nftImage: string | null;
  collectionName: string | null;
  isDehub: boolean;
  /** Every NFT in the order; more than one is a bundle. */
  items?: { contract: string; tokenId: string; amount: string; standard: 'erc721' | 'erc1155' }[];
  /** An offer on any token of the collection. */
  isCollection?: boolean;
  /** Price at the end; below `price` on a price-drop auction. */
  endPrice?: string;
  createdAt: string;
  components: OrderComponents;
  signature: string;
  makerProfile?: { username: string | null; displayName: string | null; avatarImageUrl: string | null } | null;
  /** False for orders nobody can fill right now (old DHB orders). */
  buyable?: boolean;
  unbuyableReason?: string | null;
}

/** Only single Riftn post listings share token IDs with the post API. */
export function listingPostTokenId(order: MarketOrder): string | undefined {
  if (order.kind === 'listing' && order.isDehub && (order.items?.length ?? 1) === 1) {
    return order.tokenId;
  }
}

export interface WalletNft {
  contract: string;
  tokenId: string;
  standard: 'erc721' | 'erc1155';
  name: string | null;
  image: string | null;
  collectionName: string | null;
  balance: string;
}

export interface NftDetail {
  nft: {
    contract: string;
    tokenId: string;
    name: string | null;
    image: string | null;
    collectionName: string | null;
    standard?: string;
    /** The NFT's traits from its metadata (e.g. Power, Background). */
    attributes?: { trait: string; value: string }[];
  };
  chainId: number;
  isDehub: boolean;
  listings: MarketOrder[];
  offers: MarketOrder[];
  sales: MarketOrder[];
}

// ─── Reads ───────────────────────────────────────────────────────────────

export const fetchMarketConfig = () => apiCall<MarketConfig>('/api/market/config');

export const fetchOrders = (params: Record<string, string | number | undefined>) =>
  apiCall<{ items: MarketOrder[]; hasMore: boolean }>('/api/market/orders', { params });

export interface MarketCollection {
  chainId: number;
  contract: string;
  name: string | null;
  image: string | null;
  isDehub: boolean;
  listed: number;
  floor: { amount: string; symbol: string; decimals: number } | null;
  /** Riftn Posts: how many are minted (listed or not). */
  minted?: number;
  /** Sales so far and their total, in the coin it sells in most. */
  sales?: number;
  volume?: { amount: number; symbol: string } | null;
}

export interface BestOffer {
  contract: string;
  tokenId: string;
  orderHash: string;
  price: string;
  currencySymbol: string;
  currencyDecimals: number;
  isCollection: boolean;
}

/** The best open offer on each NFT given (one chain, up to 100). */
export const fetchBestOffers = (chainId: number, items: { contract: string; tokenId: string }[]) =>
  apiCall<{ items: BestOffer[] }>('/api/market/best-offers', {
    method: 'POST',
    body: { chainId, items: items.slice(0, 100) } as unknown as Record<string, unknown>,
  });

/** A listing on OpenSea, bought through their fulfillment API. */
export interface OpenSeaListing {
  source: 'opensea';
  orderHash: string;
  protocolAddress: string;
  chainId: number;
  contract: string;
  tokenId: string;
  standard: 'erc721' | 'erc1155';
  price: string;
  currencySymbol: string;
  currencyDecimals: number;
  collectionName: string | null;
  collectionSlug: string;
  nftName: string | null;
  nftImage: string | null;
}

/** Chains OpenSea lists that the market also runs on. */
export const OPENSEA_CHAINS = [8453, 1, 137] as const;

export const fetchOpenSea = (chainId: number) =>
  apiCall<{ items: OpenSeaListing[] }>('/api/market/opensea', { params: { chainId } });

export interface ShowcaseNft {
  chainId: number;
  contract: string;
  tokenId: string;
  name: string;
  image: string | null;
  minter: string | null;
}

export const fetchCollections = (params: Record<string, string | number | undefined>) =>
  apiCall<{ items: MarketCollection[] }>('/api/market/collections', { params });

export const fetchShowcase = (params: Record<string, string | number | undefined>) =>
  apiCall<{ items: ShowcaseNft[]; collections: { chainId: number; contract: string; name: string; image: string | null; minted: number }[] }>(
    '/api/market/showcase',
    { params },
  );

export const fetchNft = (chainId: number, contract: string, tokenId: string) =>
  apiCall<NftDetail>(`/api/market/nft/${chainId}/${contract}/${tokenId}`);

export const fetchWalletNfts = (address: string, chainId: number, pageKey?: string) =>
  apiCall<{ items: WalletNft[]; pageKey: string | null }>(`/api/market/wallet/${address}`, { params: { chainId, pageKey } });

export const fetchTerms = (params: { chainId: number; contract: string; tokenId: string; price: string; currency: string }) =>
  apiCall<FeeTerms & { fee: string }>('/api/market/terms', { params });

export interface MarketAlert {
  id: string;
  chainId: number;
  contract: string;
  tokenId: string | null;
  maxPrice: number | null;
  currency: string | null;
}

export const fetchAlerts = () => apiCall<{ items: MarketAlert[] }>('/api/market/alerts', { requiresAuth: true });

export const addAlert = (body: { chainId: number; contract: string; tokenId?: string | null; maxPrice?: number | null; currency?: string | null }) =>
  apiCall<{ alert: MarketAlert }>('/api/market/alerts', { method: 'POST', requiresAuth: true, body: body as unknown as Record<string, unknown> });
