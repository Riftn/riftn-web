/**
 * Fraction Portfolio
 * ==================
 * Every post you hold fractions of, with the live on-chain balance for each.
 *
 * Uploads, trades, listings and gifts identify possible holdings. Only the
 * balance of the wallet on the matching chain establishes ownership.
 */

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getNotifications } from '@/lib/api/dehub/notifications';
import { getMyPosts, searchNFTs } from '@/lib/api/dehub/feed';
import { getFractionBalance, getFractionBalances } from '@/lib/api/token-holders';
import { fractionImageFor } from '@/lib/fraction-thumb';
import { getAuthToken, DEHUB_API_REQUEST_BASE } from '@/lib/api/dehub/core';
import { useAuth } from '@/contexts/AuthContext';

export interface PortfolioPosition {
  tokenId: string;
  chainId: number;
  balance: number;
  /** Share of the upload's 1000 fractions, 0–100. */
  percentage: number;
  title: string | null;
  imageUrl: string | null;
  postType: string | null;
  /** True when this is a post you uploaded, not one you bought into. */
  isCreator: boolean;
  /**
   * The post behind these fractions was deleted. The fractions still exist
   * on-chain, so the position is kept, but every surface hides it by default.
   */
  postDeleted?: boolean;
}

/** Positions whose post still exists, which is what the portfolio shows by default. */
export function livePositions(positions: PortfolioPosition[]): PortfolioPosition[] {
  return positions.filter((p) => !p.postDeleted);
}

interface Candidate {
  tokenId: string;
  chainId: number;
  title: string | null;
  imageUrl: string | null;
  postType: string | null;
  isCreator: boolean;
}

/**
 * One balanceOfBatch per chain gives every candidate's balance in a single
 * eth_call, cheap enough that the profile tab badge can show the real count.
 * A chain whose batch read fails falls back to one balanceOf per candidate.
 */
async function resolveBalances(
  candidates: Candidate[],
  address: string,
): Promise<PortfolioPosition[]> {
  const positions: PortfolioPosition[] = [];
  const balances = new Map<Candidate, number | null>();

  const byChain = new Map<number, Candidate[]>();
  for (const c of candidates) {
    const list = byChain.get(c.chainId) || [];
    list.push(c);
    byChain.set(c.chainId, list);
  }

  for (const [chainId, list] of byChain) {
    const batch = await getFractionBalances(address, list.map((c) => c.tokenId), chainId);
    if (batch) {
      for (const c of list) balances.set(c, batch.get(c.tokenId) ?? 0);
      continue;
    }
    // A few at a time, so a whale with 60 positions does not open 60 sockets.
    const STEP = 8;
    for (let i = 0; i < list.length; i += STEP) {
      const slice = list.slice(i, i + STEP);
      const results = await Promise.all(slice.map((c) => getFractionBalance(address, c.tokenId, c.chainId)));
      slice.forEach((c, k) => balances.set(c, results[k]));
    }
  }

  // A zero balance comes back as 0; null means the read itself failed.
  let answered = 0;
  for (const [candidate, balance] of balances) {
    if (balance !== null) answered++;
    if (!balance || balance <= 0) continue;
    positions.push({
      tokenId: candidate.tokenId,
      chainId: candidate.chainId,
      balance,
      percentage: (balance / 1000) * 100,
      title: candidate.title,
      imageUrl: candidate.imageUrl,
      postType: candidate.postType,
      isCreator: candidate.isCreator,
    });
  }

  // Every read failing is an outage, not an empty portfolio.
  if (candidates.length > 0 && answered === 0) {
    throw new Error('Fraction balances could not be read');
  }

  await markDeletedPosts(positions);
  return positions.sort((a, b) => b.balance - a.balance);
}

/**
 * Flag positions whose post was deleted.
 *
 * Deleting a post does not burn its fractions, so the balance read above still
 * finds them and they sat in the portfolio as cards that open nothing. The post
 * API answers 404 for a deleted post and only that counts: any other failure
 * leaves the position showing, so an outage never hides real holdings.
 */
async function markDeletedPosts(positions: PortfolioPosition[]): Promise<void> {
  const STEP = 8;
  for (let i = 0; i < positions.length; i += STEP) {
    await Promise.all(positions.slice(i, i + STEP).map(async (position) => {
      try {
        const res = await fetch(`${DEHUB_API_REQUEST_BASE}/api/nft_info/${encodeURIComponent(position.tokenId)}`);
        if (res.status === 404) position.postDeleted = true;
      } catch {
        // Unknown is not deleted.
      }
    }));
  }
}

type PositionRef = { token_id: string | number; chain_id: number | null };

function positionKey(tokenId: string | number, chainId: number | null) {
  return `${Number(chainId) || 8453}:${tokenId}`;
}

async function walletRows(table: 'fraction_trades' | 'fraction_listings', wallet: string) {
  const data: PositionRef[] = [];
  const size = 200;
  for (let start = 0; ; start += size) {
    const query = table === 'fraction_trades'
      ? supabase.from('fraction_trades').select('token_id, chain_id')
          .or(`seller_address.ilike.${wallet},buyer_address.ilike.${wallet}`)
      : supabase.from('fraction_listings').select('token_id, chain_id').ilike('seller_address', wallet);
    const page = await query.order('id').range(start, start + size - 1);
    if (page.error || !page.data) return { data, error: page.error };
    data.push(...page.data);
    if (page.data.length < size) return { data, error: null };
  }
}

// A direct gift has no listing or trade. The recipient's inbox supplies token
// IDs only. The same balance and deleted-post checks still apply to every ID.
async function receivedGifts(wallet: string) {
  const gifts: PositionRef[] = [];
  const limit = 30;
  const seen = new Set<string>();
  try {
    for (let page = 1; ; page++) {
      const { items } = await getNotifications(page, limit, undefined, false, ['fraction_gift']);
      const before = seen.size;
      for (const item of items) {
        if (String(item.type) !== 'fraction_gift' || item.address?.toLowerCase() !== wallet) continue;
        if (!item._id || seen.has(item._id)) continue;
        seen.add(item._id);
        const metadata = item.metadata as { tokenId?: number; chainId?: number } | undefined;
        const id = item.tokenId ?? metadata?.tokenId;
        if (id == null || !/^\d+$/.test(String(id))) continue;
        const chain = (item as { chainId?: number }).chainId ?? metadata?.chainId;
        gifts.push({ token_id: id, chain_id: Number(chain) || 8453 });
      }
      if (items.length < limit || seen.size === before) break;
    }
  } catch {
    // An unavailable inbox must not hide positions found through the market.
  }
  return gifts;
}

export function useFractionPortfolio(
  address: string | null | undefined,
  options: { enabled?: boolean; refreshOnMount?: boolean } = {},
) {
  const key = (address || '').toLowerCase();
  const { walletAddress } = useAuth();
  // `/api/myPosts` is scoped to the signed-in token, so it may only contribute
  // to your OWN portfolio. Reading it while looking at someone else's profile
  // would file your uploads under their name.
  const isSelf = !!key && key === walletAddress?.toLowerCase();

  return useQuery({
    queryKey: ['fraction-portfolio', key, isSelf],
    queryFn: async (): Promise<PortfolioPosition[]> => {
      const candidates = new Map<string, Candidate>();

      // Posts you uploaded. Needs a Riftn token; a wallet-only session simply
      // contributes nothing here rather than failing the whole query.
      if (isSelf && getAuthToken()) {
        try {
          const mine = await getMyPosts(1, 50);
          for (const post of mine.result || []) {
            const tokenId = String(post.tokenId);
            const chainId = Number((post as { chainId?: number }).chainId) || 8453;
            candidates.set(positionKey(tokenId, chainId), {
              tokenId,
              chainId,
              title: post.name || post.title || null,
              imageUrl: fractionImageFor(post, 400) || null,
              postType: post.postType || null,
              isCreator: true,
            });
          }
        } catch {
          // The market half of the portfolio is still worth showing.
        }
      } else if (key) {
        // Someone else's profile: their minted uploads are positions too (a
        // creator is minted all 1000). Without this a creator who never
        // traded showed "no fractions" on their own profile tab.
        try {
          const theirs = await searchNFTs({ creator_id: key, unit: 50, sortMode: 'new' });
          for (const post of theirs.data || []) {
            if (post.status && post.status !== 'minted') continue;
            const tokenId = String(post.tokenId);
            const chainId = Number((post as { chainId?: number }).chainId) || 8453;
            candidates.set(positionKey(tokenId, chainId), {
              tokenId,
              chainId,
              title: post.name || post.title || null,
              imageUrl: fractionImageFor(post, 400) || null,
              postType: post.postType || null,
              isCreator: true,
            });
          }
        } catch {
          // The market half of the portfolio is still worth showing.
        }
      }

      // Posts traded on either side, plus anything currently listed — a seller
      // who has never traded still holds what they put on the book. Listings
      // carry the post snapshot, so a bought-into position gets a title and
      // thumbnail without an /api/feed call.
      const [trades, ownListings, gifts, listings] = await Promise.all([
        walletRows('fraction_trades', key),
        walletRows('fraction_listings', key),
        isSelf && getAuthToken() ? receivedGifts(key) : [],
        supabase
          .from('fraction_listings')
          .select('token_id, chain_id, post_title, post_image_url, post_type')
          .limit(200),
      ]);
      // Keep the existing error state when both market reads fail and no gift is known.
      if (trades.error && ownListings.error && !gifts.length) throw trades.error;

      const snapshots = new Map<string, { title: string | null; imageUrl: string | null; type: string | null }>();
      for (const l of listings.data || []) {
        const id = positionKey(l.token_id, l.chain_id);
        if (!snapshots.has(id)) {
          snapshots.set(id, {
            title: l.post_title,
            imageUrl: l.post_image_url,
            type: l.post_type,
          });
        }
      }

      for (const row of [...trades.data, ...ownListings.data, ...gifts]) {
        const tokenId = String(row.token_id);
        const id = positionKey(tokenId, row.chain_id);
        if (candidates.has(id)) continue;
        const snap = snapshots.get(id);
        candidates.set(id, {
          tokenId,
          chainId: Number(row.chain_id) || 8453,
          title: snap?.title || null,
          imageUrl: snap?.imageUrl || null,
          postType: snap?.type || null,
          isCreator: false,
        });
      }

      return resolveBalances(Array.from(candidates.values()), key);
    },
    enabled: !!key && options.enabled !== false,
    // Each refresh reads every position's balance, so this is deliberately long.
    // Selling surfaces read the single-token balance hook instead, which is the
    // one that must be fresh.
    staleTime: 2 * 60_000,
    // A transfer from someone else cannot invalidate this wallet’s local cache.
    ...(options.refreshOnMount ? { refetchOnMount: 'always' as const } : {}),
  });
}
