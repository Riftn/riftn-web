import type { EarningsTx } from '@/lib/api/dehub/earnings';

/**
 * Where "View post" on one payment goes. A fraction sale only names its post
 * in the note ("200 fractions of #10609"). With no post left to open, a sale
 * goes to that post's fraction market instead. App twin: libs/earning-post-link.ts.
 */
export function earningPostLink(tx: Pick<EarningsTx, 'source' | 'post' | 'note' | 'affiliate'>): { kind: 'post' | 'sale'; tokenId: number; to: string } | null {
  const post = tx.post ?? tx.affiliate?.post ?? null;
  const sold = tx.source === 'fractionSales' ? Number(/#(\d+)\s*$/.exec(tx.note ?? '')?.[1] ?? 0) : 0;
  const tokenId = post?.tokenId || sold;
  if (!tokenId) return null;
  if (!post?.deleted) return { kind: 'post', tokenId, to: `/app/post/${tokenId}` };
  return tx.source === 'fractionSales' ? { kind: 'sale', tokenId, to: `/app/post/${tokenId}/info?tab=ownership` } : null;
}
