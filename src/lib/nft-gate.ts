/**
 * Holders-only posts and lives
 * ============================
 * A post or live can be locked to the holders of ONE Riftn NFT (the whole
 * post NFT or some of its fractions). The server checks balanceOf on-chain at
 * every view, so selling or sending the NFT takes access away.
 *
 * In the composer the gate rides the existing token-gate fields:
 *   tokenContract = "nft:<chainId>:<tokenId>:<collection>"   (internal only)
 *   tokenSymbol   = "NFT #<tokenId>"                          (what readers see)
 *   tokenAmount   = copies needed (whole number, at least 1)
 * buildStreamInfo turns that into lockContentNftTokenId + chain + collection,
 * and lockContentTokenSymbol keeps the "NFT #<id>" label, which is how every
 * reader surface knows the lock is an NFT and not a coin.
 */
export interface NftGateRef {
  chainId: number;
  tokenId: string;
  /** ERC-1155 collection the post NFT lives on. */
  contract: string;
}

const LABEL = /^NFT #(\d{1,20})$/;
const REF = /^nft:(\d{1,9}):(\d{1,20}):(0x[0-9a-fA-F]{40})$/;

export const nftGateLabel = (tokenId: string | number) => `NFT #${tokenId}`;

/** The NFT id behind a lock label like "NFT #9679", or null for a coin lock. */
export function nftGateIdFromLabel(label?: string | null): string | null {
  const m = LABEL.exec(String(label ?? '').trim());
  return m ? m[1] : null;
}

export const encodeNftGateRef = (ref: NftGateRef) => `nft:${ref.chainId}:${ref.tokenId}:${ref.contract}`;

export function decodeNftGateRef(value?: string | null): NftGateRef | null {
  const m = REF.exec(String(value ?? '').trim());
  return m ? { chainId: Number(m[1]), tokenId: m[2], contract: m[3] } : null;
}

/**
 * Reads a post number out of what people paste: "9679", "#9679",
 * riftn.com/app/post/9679, riftn.com/app/post/9679-some-slug, ?post=9679.
 */
export function parseNftGateInput(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const bare = /^#?(\d{1,20})$/.exec(text);
  if (bare) return bare[1];
  const path = /\/post\/(\d{1,20})(?:[-/?#]|$)/.exec(text);
  if (path) return path[1];
  const query = /[?&](?:post|tokenId|id)=(\d{1,20})(?:&|$)/.exec(text);
  return query ? query[1] : null;
}

/** Copies needed, as a whole number of at least 1. */
export function nftGateCopies(amount: string | number | undefined | null): number {
  const n = Math.ceil(Number(amount));
  return Number.isFinite(n) && n >= 1 ? n : 1;
}
