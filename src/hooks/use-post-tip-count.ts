/**
 * Hook to fetch tip count for a specific post from tip_records.
 *
 * Fetches are COALESCED: every card on a feed page used to fire its own
 * Supabase REST call (20+ per page). Requests arriving within one 50ms tick
 * are merged into a single `.in('token_id', ids)` query, then fanned back out.
 * The cache stays per-token (['post-tip-count', tokenId]) so TipModal's
 * optimistic patch + targeted invalidation keep working unchanged.
 *
 * The same rows say which gifts a post was given, so the biggest few ride
 * along (['post-top-gifts', tokenId]) and cost no query of their own.
 */
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { BASE_GIFT_TIER, GIFT_TIERS, tierFromAmount, type GiftTierKey } from '@/lib/live/gift-tiers';

/** What a post's tips come to, and the biggest gifts among them. */
interface PostTips { total: number; gifts: GiftTierKey[] }

/** How many gifts a post shows beside its count. */
export const TOP_GIFTS = 3;
const NO_GIFTS: GiftTierKey[] = [];

/** The biggest gifts among these tips, richest first, each one once. A tip under the smallest gift is no gift. */
export function topGiftsOf(amounts: number[]): GiftTierKey[] {
  const keys: GiftTierKey[] = [];
  for (const amount of [...amounts].sort((a, b) => b - a)) {
    if (!(amount >= BASE_GIFT_TIER.min) || keys.length === TOP_GIFTS) break;
    const key = tierFromAmount(amount).key;
    if (!keys.includes(key)) keys.push(key);
  }
  return keys;
}

const pendingResolvers = new Map<string, Array<(tips: PostTips) => void>>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function flushTipCountBatch() {
  flushTimer = null;
  const batch = new Map(pendingResolvers);
  pendingResolvers.clear();
  if (batch.size === 0) return;

  const ids = [...batch.keys()];
  supabase
    .from('tip_records')
    .select('token_id, amount')
    .in('token_id', ids)
    // Comment tips carry the post's token_id for context but pay the comment's
    // author, so they'd inflate this number if counted here.
    .is('comment_id', null)
    .order('amount', { ascending: false })
    .then(({ data, error }) => {
      const amounts = new Map<string, number[]>();
      if (error) {
        console.warn('[TipCount] Batch query error:', error);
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
        const tips = { total: list.reduce((sum, amount) => sum + amount, 0), gifts: topGiftsOf(list) };
        resolvers.forEach(resolve => resolve(tips));
      });
    });
}

function requestPostTips(tokenId: string): Promise<PostTips> {
  return new Promise(resolve => {
    const resolvers = pendingResolvers.get(tokenId) ?? [];
    resolvers.push(resolve);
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
  const query = useQuery({
    queryKey: ['post-tip-count', tokenId],
    queryFn: () => requestPostTips(tokenId!).then((tips) => tips.total),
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

/** The biggest gifts a post was given, richest first, for everyone who sees it. Asked for with its count, in one query. */
export function usePostTopGifts(tokenId?: string): GiftTierKey[] {
  const query = useQuery({
    queryKey: ['post-top-gifts', tokenId],
    queryFn: () => requestPostTips(tokenId!).then((tips) => (tips.gifts.length ? tips.gifts : NO_GIFTS)),
    enabled: !!tokenId,
    staleTime: 5 * 60_000,
    placeholderData: NO_GIFTS,
  });
  return query.data ?? NO_GIFTS;
}

const richestFirst = (a: GiftTierKey, b: GiftTierKey) =>
  GIFT_TIERS.findIndex((tier) => tier.key === a) - GIFT_TIERS.findIndex((tier) => tier.key === b);

/** A tip this viewer just sent shows at once: on the post's count, and among its gifts when it is big enough to be one. */
export function addPostTip(queryClient: QueryClient, tokenId: string, paid: number): void {
  queryClient.cancelQueries({ queryKey: ['post-tip-count', tokenId] });
  queryClient.setQueryData(['post-tip-count', tokenId], (old: number | undefined) => (old || 0) + paid);
  queryClient.invalidateQueries({ queryKey: ['post-tip-count', tokenId], refetchType: 'none' });
  if (!(paid >= BASE_GIFT_TIER.min)) return;
  const key = tierFromAmount(paid).key;
  queryClient.cancelQueries({ queryKey: ['post-top-gifts', tokenId] });
  queryClient.setQueryData(['post-top-gifts', tokenId], (old: GiftTierKey[] | undefined) =>
    (old?.includes(key) ? old : [...(old ?? []), key].sort(richestFirst).slice(0, TOP_GIFTS)));
  queryClient.invalidateQueries({ queryKey: ['post-top-gifts', tokenId], refetchType: 'none' });
}

/** Reads a post's tips again, once a tip has been written down. */
export function refreshPostTips(queryClient: QueryClient, tokenId: string): void {
  queryClient.invalidateQueries({ queryKey: ['post-tip-count', tokenId] });
  queryClient.invalidateQueries({ queryKey: ['post-top-gifts', tokenId] });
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
