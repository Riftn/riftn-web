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
  /** When it was minted (ISO), where the chain data has it. */
  mintedAt?: string | null;
  /** The chain data flags its collection as spam. Only the owner is sent these. */
  spam?: boolean;
}

/** Spam to keep out of the grid. A Riftn post is never spam. */
export const isSpamNft = (n: Pick<CollectedNft, 'spam' | 'riftnPost'>): boolean => !!n.spam && !n.riftnPost;

function mintTime(n: CollectedNft): number | null {
  const at = n.mintedAt ? Date.parse(n.mintedAt) : NaN;
  return Number.isFinite(at) ? at : null;
}

/** Bigger token id first; ids are decimal strings of any length. */
function tokenIdDesc(a: string, b: string): number {
  const x = a.replace(/^0+/, ''), y = b.replace(/^0+/, '');
  if (x.length !== y.length) return y.length - x.length;
  return x < y ? 1 : x > y ? -1 : 0;
}

/**
 * Newest minted first. NFTs with a mint time go by it; the rest follow, each
 * collection in the order it came with its highest (latest) token id first.
 */
export function newestMintedFirst(items: CollectedNft[]): CollectedNft[] {
  const firstSeen = new Map<string, number>();
  items.forEach((n, i) => {
    const key = `${n.chainId}:${n.contract.toLowerCase()}`;
    if (!firstSeen.has(key)) firstSeen.set(key, i);
  });
  return [...items].sort((a, b) => {
    const ta = mintTime(a), tb = mintTime(b);
    if (ta !== null && tb !== null && ta !== tb) return tb - ta;
    if (ta !== null && tb === null) return -1;
    if (ta === null && tb !== null) return 1;
    const ca = `${a.chainId}:${a.contract.toLowerCase()}`, cb = `${b.chainId}:${b.contract.toLowerCase()}`;
    if (ca !== cb) return (firstSeen.get(ca) ?? 0) - (firstSeen.get(cb) ?? 0);
    return tokenIdDesc(a.tokenId, b.tokenId);
  });
}

/**
 * Oldest minted first: the reverse of newestMintedFirst for NFTs with a mint
 * time; the rest still follow, lowest (earliest) token id first.
 */
export function oldestMintedFirst(items: CollectedNft[]): CollectedNft[] {
  const newest = newestMintedFirst(items);
  const timed = newest.filter((n) => mintTime(n) !== null).reverse();
  const untimed = newest.filter((n) => mintTime(n) === null).reverse();
  return [...timed, ...untimed];
}

export type CollectedSort = 'newest' | 'oldest';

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
