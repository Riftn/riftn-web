/**
 * Hook to fetch tip count for a specific post from tip_records.
 *
 * Fetches are COALESCED: every card on a feed page used to fire its own
 * Supabase REST call (20+ per page). Requests arriving within one 50ms tick
 * are merged into a single `.in('token_id', ids)` query, then fanned back out.
 * The cache stays per-token (['post-tip-count', tokenId]) so TipModal's
 * optimistic patch + targeted invalidation keep working unchanged.
 *
 * The same rows say which gifts a post was given, so the biggest one rides
 * along (['post-top-gift', tokenId]) and costs no query of its own.
 */
import { useEffect } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { BASE_GIFT_TIER, GIFT_TIERS, tierFromAmount, type GiftTierKey } from '@/lib/live/gift-tiers';

/** What a post's tips come to, and the biggest gift among them. */
interface PostTips { total: number; gift: GiftTierKey | null }

/** The biggest gift among these tips. A tip under the smallest gift is no gift. */
export function topGiftOf(amounts: number[]): GiftTierKey | null {
  const most = Math.max(0, ...amounts);
  return most >= BASE_GIFT_TIER.min ? tierFromAmount(most).key : null;
}

const minOf = (key: GiftTierKey) => GIFT_TIERS.find((tier) => tier.key === key)?.min ?? 0;

/** The bigger of two gifts, either of which may be missing. */
export function biggerGift(a?: GiftTierKey | null, b?: GiftTierKey | null): GiftTierKey | undefined {
  if (!a || !b) return a ?? b ?? undefined;
  return minOf(b) > minOf(a) ? b : a;
}

type Reader = { resolve: (tips: PostTips) => void; reject: (error: unknown) => void };
const pendingResolvers = new Map<string, Reader[]>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flushTipCountBatch() {
  flushTimer = null;
  const batch = new Map(pendingResolvers);
  pendingResolvers.clear();
  if (batch.size === 0) return;

  const ids = [...batch.keys()];
  void Promise.resolve(supabase
    .from('tip_records')
    .select('token_id, amount')
    .in('token_id', ids)
    // Comment tips carry the post's token_id for context but pay the comment's
    // author, so they'd inflate this number if counted here.
    .is('comment_id', null)
    .order('amount', { ascending: false }))
    .then(({ data, error }) => {
      const amounts = new Map<string, number[]>();
      if (error) {
        throw error;
      } else {
        for (const r of data || []) {
          const key = String(r.token_id);
          const list = amounts.get(key);
          if (list) list.push(Number(r.amount));
          else amounts.set(key, [Number(r.amount)]);
        }
      }
      batch.forEach((resolvers, id) => {
        const list = amounts.get(id) ?? [];
        const tips = { total: list.reduce((sum, amount) => sum + amount, 0), gift: topGiftOf(list) };
        resolvers.forEach(({ resolve }) => resolve(tips));
      });
    }).catch(error => batch.forEach(readers => readers.forEach(reader => reader.reject(error))));
}

function requestPostTips(tokenId: string): Promise<PostTips> {
  return new Promise((resolve, reject) => {
    const resolvers = pendingResolvers.get(tokenId) ?? [];
    resolvers.push({ resolve, reject });
    pendingResolvers.set(tokenId, resolvers);
    if (!flushTimer) flushTimer = setTimeout(flushTipCountBatch, 50);
  });
}

/**
 * @param backendTotal The post's own `totalTips`, already fetched as part of
 * the feed/post payload. tip_records (what this hook otherwise reports) is
 * only ever written by a client after it confirms its own send — a tip whose
 * confirmation step failed to persist (see read-tip-transaction.ts) silently
 * never lands a row there, so this hook alone can undercount. The backend's
 * own total doesn't have that gap, so it's used as a floor, never a ceiling:
 * the query result still wins once a fresh tip's optimistic patch (TipModal)
 * pushes it above the backend snapshot.
 */
export function usePostTipCount(tokenId?: string, backendTotal?: number) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['post-tip-count', tokenId],
    queryFn: async () => {
      const tips = await requestPostTips(tokenId!);
      if (tips.gift) {
        client.setQueryData(['post-top-gift', tokenId], (old: GiftTierKey | null | undefined) => biggerGift(old, tips.gift));
      }
      return tips.total;
    },
    retry: 1,
    enabled: !!tokenId,
    // Tips change rarely; the tipped post's own count is patched optimistically
    // and invalidated by TipModal, so a long staleTime costs no freshness.
    staleTime: 5 * 60_000,
    // Nearly every post answers "none": the card shows that already.
    placeholderData: 0,
  });
  // Only the number. Handing on the whole query drew every card in the feed
  // again when its request started and again when it ended.
  return { data: Math.max(query.data ?? 0, backendTotal ?? 0) };
}

/** The biggest gift a post was given, for everyone who sees it. Asked for with its count, in one query. */
export function usePostTopGift(tokenId?: string, displayedTotal = 0): GiftTierKey | undefined {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['post-top-gift', tokenId],
    queryFn: async () => {
      const tips = await requestPostTips(tokenId!);
      const old = client.getQueryData<GiftTierKey | null>(['post-top-gift', tokenId]);
      return biggerGift(old, tips.gift) ?? null;
    },
    retry: 1,
    enabled: !!tokenId,
    staleTime: 5 * 60_000,
    // Most posts have none: the plain diamond shows that already.
    placeholderData: null,
  });
  // A fresh feed total can arrive while a previous empty gift is still cached.
  // Use that change to recheck the receipts, never to infer a gift tier.
  const { refetch } = query;
  useEffect(() => {
    if (!tokenId || displayedTotal < BASE_GIFT_TIER.min) return;
    const key = ['post-top-gift', tokenId];
    if (client.getQueryState(key)?.fetchStatus !== 'idle') return;
    const total = client.getQueryData<number>(['post-tip-count', tokenId]) ?? 0;
    if (displayedTotal > total || !client.getQueryData(key)) void refetch({ cancelRefetch: false });
  }, [client, tokenId, displayedTotal, refetch]);
  return query.data ?? undefined;
}

/** A tip this viewer just sent shows at once: on the post's count, and in the diamond's place when it is the biggest gift yet. */
export function addPostTip(queryClient: QueryClient, tokenId: string, paid: number): void {
  queryClient.cancelQueries({ queryKey: ['post-tip-count', tokenId] });
  queryClient.setQueryData(['post-tip-count', tokenId], (old: number | undefined) => (old || 0) + paid);
  queryClient.invalidateQueries({ queryKey: ['post-tip-count', tokenId], refetchType: 'none' });
  if (!(paid >= BASE_GIFT_TIER.min)) return;
  const key = tierFromAmount(paid).key;
  queryClient.cancelQueries({ queryKey: ['post-top-gift', tokenId] });
  queryClient.setQueryData(['post-top-gift', tokenId], (old: GiftTierKey | null | undefined) => biggerGift(old, key));
  queryClient.invalidateQueries({ queryKey: ['post-top-gift', tokenId], refetchType: 'none' });
}

/** Reads a post's tips again, once a tip has been written down. */
export function refreshPostTips(queryClient: QueryClient, tokenId: string): void {
  queryClient.invalidateQueries({ queryKey: ['post-tip-count', tokenId] });
  queryClient.invalidateQueries({ queryKey: ['post-top-gift', tokenId] });
}

// Same coalescing, keyed by wallet: which of these posts has this viewer tipped?
const pendingTipped = new Map<string, Map<string, Array<(tipped: boolean) => void>>>();
let tippedTimer: ReturnType<typeof setTimeout> | null = null;

function flushViewerTipped() {
  tippedTimer = null;
  const byWallet = new Map(pendingTipped);
  pendingTipped.clear();
  byWallet.forEach((batch, wallet) => {
    supabase
      .from('tip_records')
      .select('token_id')
      .in('token_id', [...batch.keys()])
      .eq('sender_address', wallet)
      .is('comment_id', null)
      .then(({ data, error }) => {
        if (error) console.warn('[ViewerTipped] Batch query error:', error);
        const hit = new Set((data || []).map((r) => String(r.token_id)));
        batch.forEach((resolvers, id) => resolvers.forEach((resolve) => resolve(hit.has(id))));
      });
  });
}

function requestViewerTipped(tokenId: string, wallet: string): Promise<boolean> {
  return new Promise((resolve) => {
    const batch = pendingTipped.get(wallet) ?? new Map();
    const resolvers = batch.get(tokenId) ?? [];
    resolvers.push(resolve);
    batch.set(tokenId, resolvers);
    pendingTipped.set(wallet, batch);
    if (!tippedTimer) tippedTimer = setTimeout(flushViewerTipped, 50);
  });
}

/** Whether this wallet has ever tipped this post — lights the tip gem on load. */
export function useViewerTippedPost(tokenId?: string, walletAddress?: string | null) {
  const wallet = walletAddress?.toLowerCase();
  const query = useQuery({
    queryKey: ['post-viewer-tipped', tokenId, wallet],
    queryFn: () => requestViewerTipped(tokenId!, wallet!),
    enabled: !!tokenId && !!wallet,
    staleTime: 10 * 60_000,
  });
  return query.data ?? false;
}
