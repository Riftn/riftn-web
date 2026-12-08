/**
 * Every NFT a wallet holds, on every chain Riftn reads (Polygon included):
 * the Wallet page NFT section and the profile Collected tab. Kept apart from
 * market.ts so a profile visit does not load the wallet signing code.
 */
import { apiCall } from '@/lib/api/dehub/core';

/** Profile setting (customs) that hides the Collected tab from visitors. Absent means shown. */
export const COLLECTED_VISIBILITY_KEY = 'collectedVisibility';

export function collectedIsPublic(customs: Record<string, unknown> | null | undefined): boolean {
  return customs?.[COLLECTED_VISIBILITY_KEY] !== 'hidden';
}

/** Chains read for Collected, in the order their filter tabs show. */
export const COLLECTED_CHAINS = [56, 8453, 1, 137, 4663] as const;
export const COLLECTED_CHAIN_NAME: Record<number, string> = { 56: 'BNB', 8453: 'Base', 1: 'Ethereum', 137: 'Polygon', 4663: 'Robinhood' };

export interface CollectedNft {
  chainId: number;
  contract: string;
  tokenId: string;
  standard: 'erc721' | 'erc1155';
  name: string | null;
  image: string | null;
  collectionName: string | null;
  balance: string;
  /** A Riftn post minted as an NFT: tokenId is the post. */
  riftnPost?: boolean;
}

export interface CollectedPage {
  hidden: boolean;
  items: CollectedNft[];
  /** Next page key per chain still holding more. */
  more: Record<string, string>;
  failed: number[];
}

export const fetchCollected = (address: string, chainId?: number, pageKey?: string) =>
  apiCall<CollectedPage>(`/api/market/collected/${address.toLowerCase()}`, { params: { chainId, pageKey } });

/** Where an NFT on a chain Riftn does not trade on can be looked at. */
export function outsideNftUrl(n: Pick<CollectedNft, 'chainId' | 'contract' | 'tokenId'>): string {
  const slug: Record<number, string> = { 137: 'matic', 1: 'ethereum', 8453: 'base', 56: 'bsc' };
  return `https://opensea.io/assets/${slug[n.chainId] ?? 'matic'}/${n.contract}/${n.tokenId}`;
}
