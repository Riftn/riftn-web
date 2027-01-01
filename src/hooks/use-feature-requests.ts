import { notifyBuildMentions } from '@/lib/build-mentions';
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Feature Requests Hook
 * =====================
 * Data fetching and mutations for the feature request board.
 * Uses Supabase directly for CRUD operations with optimistic updates.
 * Aggressively cached in sessionStorage for instant page loads.
 */

import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { getAccountInfo, getAccountByUsername } from '@/lib/api/dehub';
import { extractAvatarPath } from '@/lib/media-url';
import { escapeFilterValue } from '@/lib/postgrest-filter';
import { MAX_FEATURE_ATTACHMENTS } from '@/lib/feature-attachments';
import { waitingOptionsSince, type OptionComment } from '@/lib/request-options';
import { collectWebDeviceInfo } from '@/lib/device-info';
import { isNetworkError } from '@/lib/network-error';
import { readAllRows } from '@/lib/read-all-rows';
import i18n from '@/i18n';
import { translateCopy as _translateCopy } from '@/i18n/copy';

/**
 * True when a write failed only because the column has not reached this
 * database yet. PostgREST reports it from its schema cache (PGRST204); Postgres
 * reports it directly (42703) when the cache is stale in the other direction.
 */
function isMissingColumn(error: unknown, column: string): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  if (e.code !== 'PGRST204' && e.code !== '42703') return false;
  return typeof e.message === 'string' && e.message.includes(column);
}

export type FeatureCategory = 'ui_ux' | 'performance' | 'new_feature' | 'bug_fix' | 'integration' | 'other';
export type FeatureStatus = 'open' | 'under_review' | 'planned' | 'in_progress' | 'completed' | 'shipped' | 'declined';
export type FeatureSort = 'most_voted' | 'newest';

export interface FeatureRequest {
  id: string;
  title: string;
  description: string;
  category: FeatureCategory;
  status: FeatureStatus;
  author_wallet_address: string;
  author_username: string | null;
  author_avatar: string | null;
  image_url: string | null;
  /** Every attachment; `image_url` mirrors the first. Read via featureAttachments(). */
  image_urls?: string[] | null;
  shipped_url?: string | null;
  /** Model that built it, set when the row is marked Shipped. */
  shipped_model?: string | null;
  /** Short tag shown next to the status, e.g. "Future review". */
  status_note?: string | null;
  /** Shipped with a head start for its poster until this time (lib/early-access). */
  early_access_until?: string | null;
  /** Seen only by its poster and the team until the poster makes it public. */
  is_private?: boolean | null;
  /** The request this one was combined into; it leaves the lists but keeps its link. */
  combined_into?: string | null;
  vote_count: number;
  like_count: number;
  dislike_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
}

export interface FeatureRequestVote {
  id: string;
  feature_request_id: string;
  wallet_address: string;
  vote_type: number;
}

const CATEGORY_LABELS: Record<FeatureCategory, string> = {
  get ui_ux() { return _translateCopy("copy.4599f843c38a", { defaultValue: "UI/UX" }); },
  get performance() { return _translateCopy("copy.442aded87a55", { defaultValue: "Performance" }); },
  get new_feature() { return _translateCopy("copy.badca3cc6ee9", { defaultValue: "New feature" }); },
  get bug_fix() { return _translateCopy("copy.f082d3499d2d", { defaultValue: "Bug fix" }); },
  get integration() { return _translateCopy("copy.9a42d40a3f31", { defaultValue: "Integration" }); },
  get other() { return _translateCopy("copy.f97e9da0e3b8", { defaultValue: "Other" }); },
};

// Rows submitted before the category enum settled carried `feature`/`bug`.
// They aren't in CATEGORY_LABELS, so they rendered a blank badge and were
// invisible under every filter chip except "All".
//
// Both the backfill and the CHECK constraint that stops it recurring live in
// supabase/migrations/20260728000000_normalize_feature_request_categories.sql,
// so the DB can no longer serve these values. This map is kept as the read-side
// belt to that braces: it's what makes normalizeCategory total, so an unknown
// category (constraint dropped, a value added server-side ahead of a client
// release) degrades to a sensible badge instead of a blank one.
const LEGACY_CATEGORY_ALIASES: Record<string, FeatureCategory> = {
  feature: 'new_feature',
  bug: 'bug_fix',
};

export function normalizeCategory(category: string): FeatureCategory {
  if (category in CATEGORY_LABELS) return category as FeatureCategory;
  return LEGACY_CATEGORY_ALIASES[category] ?? 'other';
}

function normalizeRows(rows: FeatureRequest[]): FeatureRequest[] {
  return rows.map((r) =>
    r.category in CATEGORY_LABELS ? r : { ...r, category: normalizeCategory(r.category) }
  );
}

const STATUS_LABELS: Record<FeatureStatus, string> = {
  get open() { return _translateCopy("copy.ed077f3d8125", { defaultValue: "Open" }); },
  get under_review() { return _translateCopy("copy.115fe4ba8ea9", { defaultValue: "Under review" }); },
  get planned() { return _translateCopy("copy.fb6f7c93e6bf", { defaultValue: "Planned" }); },
  get in_progress() { return _translateCopy("copy.b4cc4b07c300", { defaultValue: "In progress" }); },
  get completed() { return _translateCopy("copy.d332dadf1646", { defaultValue: "Shipped" }); },
  get shipped() { return _translateCopy("copy.d332dadf1646", { defaultValue: "Shipped" }); },
  get declined() { return _translateCopy("copy.2ab63e6ced90", { defaultValue: "Not feasible" }); },
};

export { CATEGORY_LABELS, STATUS_LABELS };

// Session-level cache for instant page loads
const CACHE_KEY = 'feature-requests-cache';
const SHIPPED_CACHE_KEY = 'feature-requests-shipped-cache';
const IN_PROGRESS_CACHE_KEY = 'feature-requests-in-progress-cache';


function getSessionCache<T>(key: string): T | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return undefined;
    const { data, ts } = JSON.parse(raw);
    // Cache valid for 5 minutes
    if (Date.now() - ts > 5 * 60 * 1000) return undefined;
    return data as T;
  } catch { return undefined; }
}

function setSessionCache(key: string, data: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }));
  } catch { /* quota exceeded — ignore */ }
}

const PAGE_SIZE = 15;

// One request can sit in four caches at once: the paged Prompts list, the
// Queued and Shipped arrays, and the single row a notification deep link pins.
// Patching only the paged list left votes and comment counts frozen on every
// Queued and Shipped card, which is where most of the board lives.
const FEATURE_ROW_KEYS = [
  ['feature-requests'],
  ['feature-requests-shipped'],
  ['feature-requests-in-progress'],
  ['feature-requests-options'],
  ['feature-requests-not-feasible'],
  ['feature-requests-private'],
  ['feature-request'],
] as const;

type FeatureQueryClient = ReturnType<typeof useQueryClient>;

export function patchFeatureRow(
  queryClient: FeatureQueryClient,
  id: string,
  patch: (row: FeatureRequest) => FeatureRequest,
) {
  const apply = (row: FeatureRequest) => (row?.id === id ? patch(row) : row);
  for (const queryKey of FEATURE_ROW_KEYS) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    queryClient.setQueriesData({ queryKey }, (old: any) => {
      if (!old) return old;
      if (Array.isArray(old.pages)) return { ...old, pages: old.pages.map((page: FeatureRequest[]) => page.map(apply)) };
      if (Array.isArray(old)) return old.map(apply);
      if (typeof old === 'object' && 'id' in old) return apply(old);
      return old;
    });
  }
}

function snapshotFeatureRows(queryClient: FeatureQueryClient) {
  return FEATURE_ROW_KEYS.flatMap((queryKey) => queryClient.getQueriesData({ queryKey }));
}

// Edits and deletes change what a row says or whether it exists, so every list
// that can hold it refetches, not only Prompts.
function invalidateFeatureRows(queryClient: FeatureQueryClient) {
  for (const queryKey of FEATURE_ROW_KEYS) queryClient.invalidateQueries({ queryKey });
  queryClient.invalidateQueries({ queryKey: ['feature-requests-total-count'] });
}

/**
 * The assistant may have moved the request itself ("mark this as shipped"), so
 * the lists show it where it is now. Options keeps its cards until it is opened
 * again: a card must not vanish from under the reader who just replied.
 */
export function refreshMovedRequests(queryClient: FeatureQueryClient) {
  for (const queryKey of FEATURE_ROW_KEYS) {
    if (queryKey[0] !== 'feature-requests-options') queryClient.invalidateQueries({ queryKey });
  }
  queryClient.invalidateQueries({ queryKey: ['feature-requests-total-count'] });
}

// Every category a filter chip should match, including the legacy aliases that
// fold into it — so picking "New Feature" also surfaces rows still stored as
// `feature`.
function categoryFilterValues(category: FeatureCategory): string[] {
  const legacy = Object.entries(LEGACY_CATEGORY_ALIASES)
    .filter(([, modern]) => modern === category)
    .map(([old]) => old);
  return [category, ...legacy];
}

/** An edit made on another device shows as soon as the person looks at the board again. */
const BOARD_FRESHNESS = { staleTime: 15_000, refetchOnWindowFocus: true } as const;

export function useFeatureRequests(sort: FeatureSort, category: FeatureCategory | 'all', search: string, authorWallet?: string) {
  return useInfiniteQuery({
    queryKey: ['feature-requests', sort, category, search, authorWallet],
    queryFn: async ({ pageParam = 0 }) => {
      let query = supabase
        .from('feature_requests')
        .select('*');

      if (authorWallet) query = query.ilike('author_wallet_address', authorWallet);
      if (category !== 'all') {
        query = query.in('category', categoryFilterValues(category));
      }

      const term = search.trim();
      if (term.startsWith('@')) {
        // "@usd" lists that person's prompts.
        const handle = term.slice(1).replace(/[%_\\]/g, '');
        if (handle) query = query.ilike('author_username', `${handle}%`);
      } else if (term) {
        const pattern = escapeFilterValue(`%${term}%`);
        query = query.or(`title.ilike.${pattern},description.ilike.${pattern},author_username.ilike.${pattern}`);
      }

      switch (sort) {
        case 'most_voted':
          query = query.order('vote_count', { ascending: false }).order('created_at', { ascending: false });
          break;
        case 'newest':
          query = query.order('created_at', { ascending: false });
          break;
      }

      // Exclude shipped/completed features from the main list — and declined
      // ones, which are resolved too. In-progress items live on the Shipping tab.
      query = query.is('combined_into', null).not('status', 'in', '("completed","shipped","declined","in_progress")');


      // Pagination
      query = query.range(pageParam, pageParam + PAGE_SIZE - 1);

      const { data, error } = await query;
      if (error) throw error;
      return normalizeRows((data || []) as FeatureRequest[]);
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < PAGE_SIZE) return undefined;
      return allPages.length * PAGE_SIZE;
    },
    ...BOARD_FRESHNESS,
    gcTime: 5 * 60_000,
  });
}

/**
 * One feature request by id, for a deep link that has to work whatever the
 * board is currently showing.
 *
 * A notification names a request that may be shipped, declined, filtered out by
 * the active category, or eighty rows down the infinite list — none of which the
 * list query would return. This fetches the single row so the page can pin it
 * above everything else. A request that has since been deleted comes back null
 * rather than throwing, and the page simply shows the normal board.
 */
export function useFeatureRequest(id: string | null) {
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  return useQuery({
    queryKey: ['feature-request', id, wallet],
    queryFn: async () => {
      if (!id) return null;
      const read = () => supabase
        .from('feature_requests')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      const first = await read();
      if (first.error) throw first.error;
      let data = first.data;
      // A private request is only readable as its poster or the team.
      if (!data && wallet) {
        const signed = await read().setHeader('x-wallet-address', wallet);
        if (!signed.error) data = signed.data;
      }
      if (!data) return null;
      return normalizeRows([data as FeatureRequest])[0] ?? null;
    },
    enabled: !!id,
    // One card is all a link asks for: keep trying through a weak connection.
    retry: (failures) => failures < 4 && navigator.onLine,
    retryDelay: (failures) => Math.min(500 * 2 ** failures, 4000),
    ...BOARD_FRESHNESS,
  });
}

/**
 * The requests behind a list of ids, whatever their status, tab or page: the
 * Build board's Saved list. Kept in the order the ids were saved (newest
 * first); ids that no longer resolve simply drop out.
 */
export function useFeatureRequestsByIds(ids: string[], enabled = true) {
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  return useQuery({
    queryKey: ['feature-requests-by-id', ids, wallet],
    queryFn: async () => {
      const byId = new Map<string, FeatureRequest>();
      // Keep each PostgREST id filter small enough for a GET request.
      const batchSize = 50;
      for (let start = 0; start < ids.length; start += batchSize) {
        const batch = ids.slice(start, start + batchSize);
        const read = () => supabase.from('feature_requests').select('*').in('id', batch);
        const first = await read();
        if (first.error) throw first.error;
        let rows = (first.data ?? []) as FeatureRequest[];
        // Private requests only come back as their poster or the team.
        if (wallet && rows.length < batch.length) {
          const signed = await read().setHeader('x-wallet-address', wallet);
          if (!signed.error && signed.data) rows = signed.data as FeatureRequest[];
        }
        for (const row of normalizeRows(rows)) byId.set(row.id, row);
      }
      return ids.map((id) => byId.get(id)).filter((row): row is FeatureRequest => !!row);
    },
    enabled: enabled && ids.length > 0,
    ...BOARD_FRESHNESS,
    // Unsaving one changes the id list; keep the rows on screen meanwhile.
    placeholderData: (previous, query) => query?.queryKey[2] === wallet ? previous : undefined,
  });
}

// `total` is every idea ever submitted (the header line); `open` is what the
// Requests tab actually lists, counted with the same status filter the list
// uses so the badge can't drift from the rows below it.
export function useFeatureCounts(authorWallet?: string) {
  return useQuery({
    queryKey: ['feature-requests-total-count', authorWallet],
    queryFn: async () => {
      const count = () => {
        const query = supabase.from('feature_requests').select('*', { count: 'exact', head: true }).is('combined_into', null);
        return authorWallet ? query.ilike('author_wallet_address', authorWallet) : query;
      };
      const [totalRes, openRes, shippedRes] = await Promise.all([
        count(),
        count().not('status', 'in', '("completed","shipped","declined","in_progress")'),
        count().in('status', SHIPPED),
      ]);
      if (totalRes.error) throw totalRes.error;
      if (openRes.error) throw openRes.error;
      if (shippedRes.error) throw shippedRes.error;
      return { total: totalRes.count ?? 0, open: openRes.count ?? 0, shipped: shippedRes.count ?? 0 };
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
}

function readStatusRows(statuses: FeatureStatus[], authorWallet: string | undefined, from: number, to: number) {
  let query = supabase.from('feature_requests').select('*').is('combined_into', null).in('status', statuses);
  if (authorWallet) query = query.ilike('author_wallet_address', authorWallet);
  return query.order(statuses.includes('shipped') ? 'created_at' : 'updated_at', { ascending: false })
    .order('id', { ascending: false }).range(from, to);
}

// The REST API caps each response, so the whole list comes in pages.
const fetchStatusRows = async (statuses: FeatureStatus[], authorWallet?: string): Promise<FeatureRequest[]> =>
  normalizeRows(await readAllRows((from, to) => readStatusRows(statuses, authorWallet, from, to) as PromiseLike<{ data: FeatureRequest[] | null; error: unknown }>, 500));

const SHIPPED: FeatureStatus[] = ['completed', 'shipped'];
/** The newest shipped requests that come with the page. */
const FIRST_SHIPPED = 60;

/**
 * Shipped holds nearly the whole board, about 3 MB. The page comes with the
 * newest rows, so the tab opens at once; the rest is only read with `all`
 * (the tab is open, or something counts, searches or sorts the whole list).
 * `complete` says whether the rows are all of them.
 */
export function useShippedFeatures(authorWallet?: string, all = true) {
  const first = useQuery({
    queryKey: ['feature-requests-shipped', authorWallet, 'first'],
    queryFn: async () => {
      const { data, error } = await readStatusRows(SHIPPED, authorWallet, 0, FIRST_SHIPPED - 1);
      if (error) throw error;
      const result = normalizeRows((data ?? []) as FeatureRequest[]);
      if (!authorWallet) setSessionCache(SHIPPED_CACHE_KEY, result);
      return result;
    },
    initialData: () => authorWallet ? undefined : getSessionCache<FeatureRequest[]>(SHIPPED_CACHE_KEY),
    initialDataUpdatedAt: () => {
      if (authorWallet) return undefined;
      try {
        const raw = sessionStorage.getItem(SHIPPED_CACHE_KEY);
        if (raw) return JSON.parse(raw).ts;
      } catch {}
      return undefined;
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
  const few = !!first.data && first.data.length < FIRST_SHIPPED;
  const rest = useQuery({
    queryKey: ['feature-requests-shipped', authorWallet],
    queryFn: () => fetchStatusRows(SHIPPED, authorWallet),
    enabled: all && !few,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
  return {
    data: rest.data ?? first.data,
    complete: !!rest.data || few,
    isLoading: !rest.data && first.isLoading,
    isLoadingError: !rest.data && (first.isLoadingError || rest.isLoadingError),
    refetch: () => Promise.all([first.refetch(), ...(all && !few ? [rest.refetch()] : [])]),
  };
}

export function useInProgressFeatures(authorWallet?: string) {
  return useQuery({
    queryKey: ['feature-requests-in-progress', authorWallet],
    queryFn: async () => {
      const result = await fetchStatusRows(['in_progress'], authorWallet);
      if (!authorWallet) setSessionCache(IN_PROGRESS_CACHE_KEY, result);
      return result;
    },
    initialData: () => authorWallet ? undefined : getSessionCache<FeatureRequest[]>(IN_PROGRESS_CACHE_KEY),
    initialDataUpdatedAt: () => {
      if (authorWallet) return undefined;
      try {
        const raw = sessionStorage.getItem(IN_PROGRESS_CACHE_KEY);
        if (raw) return JSON.parse(raw).ts;
      } catch {}
      return undefined;
    },
    ...BOARD_FRESHNESS,
    gcTime: 5 * 60_000,
  });
}

/** How many of someone's newest shipped requests are checked for a notice they have not seen. */
const SHIPPED_NOTICE_LOOKBACK = 100;

/**
 * "Options": requests waiting for someone to pick one of the choices
 * @assistant posted, whichever of Prompts or Queued they sit in. Newest
 * options first. One read covers it: only unfinished requests are looked at.
 */
export function useOptionFeatures() {
  return useQuery({
    queryKey: ['feature-requests-options'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('feature_requests')
        .select('*, comments:feature_request_comments(wallet_address, content, created_at)')
        .is('combined_into', null)
        .not('status', 'in', '("completed","shipped","declined")')
        .limit(500);
      if (error) throw error;
      const waiting: { row: FeatureRequest; since: string }[] = [];
      for (const { comments, ...row } of (data ?? []) as unknown as (FeatureRequest & { comments: OptionComment[] | null })[]) {
        const since = waitingOptionsSince(comments ?? []);
        if (since) waiting.push({ row, since });
      }
      waiting.sort((a, b) => Date.parse(b.since) - Date.parse(a.since));
      return normalizeRows(waiting.map(({ row }) => row));
    },
    ...BOARD_FRESHNESS,
    gcTime: 5 * 60_000,
  });
}

// "Not feasible" — requests the board owners have ruled out (status
// `declined`), with their optional reason in status_note. Few rows, so one
// query and newest decisions first.
export function useNotFeasibleFeatures(authorWallet?: string) {
  return useQuery({
    queryKey: ['feature-requests-not-feasible', authorWallet],
    queryFn: () => fetchStatusRows(['declined'], authorWallet),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
}

const VOTE_PAGE = 1000;

export function useUserVotes() {
  const { walletAddress } = useAuth();

  return useQuery({
    queryKey: ['feature-request-votes', walletAddress],
    queryFn: async () => {
      if (!walletAddress) return {};
      const voteMap: Record<string, number> = {};
      // One answer holds 1,000 rows at most, so the likes past that looked gone.
      for (let from = 0; ; from += VOTE_PAGE) {
        const { data, error } = await supabase
          .from('feature_request_votes')
          .select('feature_request_id, vote_type')
          .eq('wallet_address', walletAddress.toLowerCase())
          .order('feature_request_id')
          .range(from, from + VOTE_PAGE - 1);
        if (error) throw error;
        for (const vote of data ?? []) voteMap[vote.feature_request_id] = vote.vote_type;
        if ((data?.length ?? 0) < VOTE_PAGE) return voteMap;
      }
    },
    enabled: !!walletAddress,
    staleTime: 60_000,
  });
}

// The generated Database type doesn't include this table yet (managed via
// migration, not regenerated) — reach it through a loosely-typed handle,
// same escape hatch santa-leaderboard.ts uses.
const shippedNotifications = () =>
  (supabase as unknown as { from: (t: string) => any }).from('feature_shipped_notifications');

export interface ShippedFeatureNotice {
  id: string;
  title: string;
  description: string;
  category: FeatureCategory;
  shipped_url: string | null;
  updated_at: string;
}

// Shipped items authored by this wallet that it hasn't been shown a
// "your request shipped!" popup for yet — includes items shipped long before
// this table existed, since eligibility is just "shipped + not yet notified".
// Throw-proof (same reasoning as santa-leaderboard.ts): if the
// feature_shipped_notifications migration hasn't landed yet, this quietly
// returns [] instead of erroring on every authenticated page load.
export function useUnnotifiedShippedFeatures() {
  const { walletAddress, isAuthenticated } = useAuth();

  return useQuery({
    queryKey: ['feature-requests-unnotified-shipped', walletAddress],
    queryFn: async () => {
      const wallet = walletAddress!.toLowerCase();

      try {
        const shippedRes = await supabase
          .from('feature_requests')
          .select('id, title, description, category, shipped_url, updated_at')
          .eq('author_wallet_address', wallet)
          .in('status', ['completed', 'shipped'])
          .order('updated_at', { ascending: false })
          .limit(SHIPPED_NOTICE_LOOKBACK);
        if (shippedRes.error || !shippedRes.data?.length) return [];

        // Asked for by id: a whole history stops at 1,000 rows, and everything past that came up again on every visit.
        const notifiedRes = await shippedNotifications()
          .select('feature_request_id')
          .eq('wallet_address', wallet)
          .in('feature_request_id', shippedRes.data.map((f) => f.id))
          .setHeader('x-wallet-address', wallet);
        if (notifiedRes.error) return [];

        const notifiedIds = new Set(
          ((notifiedRes.data || []) as { feature_request_id: string }[]).map((n) => n.feature_request_id)
        );
        return ((shippedRes.data || []) as ShippedFeatureNotice[]).filter((f) => !notifiedIds.has(f.id));
      } catch {
        return [];
      }
    },
    enabled: isAuthenticated && !!walletAddress,
    staleTime: 60_000,
    retry: false,
  });
}

// Marks a batch of shipped feature requests as "notified" for this wallet so
// the popup never shows again for them (upsert + ignoreDuplicates makes this
// safe to call more than once, e.g. from two tabs).
export function useMarkShippedNotified() {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  return useMutation({
    mutationFn: async (featureRequestIds: string[]) => {
      if (!walletAddress || featureRequestIds.length === 0) return;
      const wallet = walletAddress.toLowerCase();
      const rows = featureRequestIds.map((feature_request_id) => ({
        wallet_address: wallet,
        feature_request_id,
      }));

      const { error } = await shippedNotifications()
        .upsert(rows, { onConflict: 'wallet_address,feature_request_id', ignoreDuplicates: true })
        .setHeader('x-wallet-address', wallet);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feature-requests-unnotified-shipped', walletAddress] });
    },
  });
}

/**
 * Put a request's attachments in the `feature-media` bucket and hand back
 * their public URLs, in order.
 */
async function uploadFeatureFiles(files: File[], walletAddress: string): Promise<string[]> {
  const urls: string[] = [];
  // Sequential rather than parallel: the filename is stamped with Date.now(),
  // and concurrent uploads of same-extension files collide on it.
  for (const [index, file] of files.entries()) {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
    const filePath = `${walletAddress.toLowerCase()}/${Date.now()}-${index}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from('feature-media')
      .upload(filePath, file, { contentType: file.type, upsert: false });
    if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);
    const { data: urlData } = supabase.storage.from('feature-media').getPublicUrl(filePath);
    urls.push(urlData.publicUrl);
  }
  return urls;
}

/**
 * Sends the device snapshot for a just-posted request. Fire and forget: a
 * failure here must never cost the user their post. Board owners read it back
 * with useFeatureDeviceInfo.
 */
function attachDeviceInfo(id: string | undefined, walletAddress: string, username?: string | null) {
  if (!id) return;
  try {
    const info = collectWebDeviceInfo({ username, wallet: walletAddress, language: i18n.language });
    // attach_feature_request_device_info is newer than the generated types.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    void (supabase as any)
      .rpc('attach_feature_request_device_info', { p_id: id, p_info: info })
      .setHeader('x-wallet-address', walletAddress.toLowerCase())
      .then(({ error }: { error: unknown }) => { if (error) console.warn('Device info not attached', error); });
  } catch (err) {
    console.warn('Device info not attached', err);
  }
}

/** A repeat of the same request inside this window is the same request. */
const DUPLICATE_WINDOW_MS = 2 * 60_000;

/**
 * The request this person already posted with these same words in the last
 * two minutes, if any. Matched on the body: an untitled request gets its title
 * written by the server a moment later, so the title can differ from what was
 * typed. A request with no body is matched on its title instead.
 */
async function findRecentDuplicate(walletAddress: string, title: string, description: string) {
  const body = description.trim();
  const heading = title.trim();
  if (!body && !heading) return null;
  const wallet = walletAddress.toLowerCase();
  let query = supabase
    .from('feature_requests')
    .select()
    .eq('author_wallet_address', wallet)
    .gte('created_at', new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString());
  query = body ? query.eq('description', body) : query.eq('title', heading);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
    .setHeader('x-wallet-address', wallet);
  if (error) return null;
  return data;
}

/** When to look again for the title the server writes for an untitled request. */
const TITLE_REFRESH_DELAYS_MS = [4_000, 12_000];

export function useSubmitFeatureRequest() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress, user } = useAuth();

  return useMutation({
    mutationFn: async ({ title, description, category, mediaFiles, isPrivate = false }: { title: string; description: string; category: FeatureCategory; mediaFiles?: File[] | null; isPrivate?: boolean }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));

      // Safe to send twice: the same words from the same person within two
      // minutes are the same request, so a second tap (or a retry after the
      // first send's answer was lost) returns the row already posted.
      const already = await findRecentDuplicate(walletAddress, title, description);
      if (already) return already;

      const files = (mediaFiles ?? []).slice(0, MAX_FEATURE_ATTACHMENTS);
      const imageUrls = await uploadFeatureFiles(files, walletAddress);

      const imageUrl = imageUrls[0] ?? null;

      // Resolve avatar: auth context → wallet lookup → username lookup
      let avatarPath = user?.avatarImageUrl || null;
      if (!avatarPath && walletAddress) {
        try {
          const accountInfo = await getAccountInfo(walletAddress);
          avatarPath = extractAvatarPath(accountInfo) || null;
        } catch {
          // continue to username fallback
        }
      }
      if (!avatarPath && user?.username) {
        try {
          const accountInfoByUsername = await getAccountByUsername(user.username, walletAddress);
          avatarPath = extractAvatarPath(accountInfoByUsername) || null;
        } catch {
          // Silently fail — avatar is optional
        }
      }

      const row = {
        title: title.trim(),
        description: description.trim(),
        category,
        image_url: imageUrl,
        author_wallet_address: walletAddress.toLowerCase(),
        author_username: user?.username || null,
        author_avatar: avatarPath,
        ...(isPrivate ? { is_private: true } : {}),
      };

      // image_urls postdates the generated types, so the payload is widened to
      // the row shape the database actually accepts.
      type FeatureRequestInsert = typeof row & { image_urls?: string[] };
      const insert = async (payload: FeatureRequestInsert) => {
        const result = await supabase
          .from('feature_requests')
          .insert(payload)
          .select()
          .single()
          .setHeader('x-wallet-address', walletAddress.toLowerCase());
        if (!result.error && result.data?.id) {
          // A duplicate or a recovered network response isn't a new submission.
          void notifyBuildMentions({
            featureRequestId: result.data.id,
            isPrivate,
            featureTitle: row.title,
            // The default heading is the first 100 characters and can cut a handle in half.
            content: row.description.startsWith(row.title) ? row.description : row.title + '\n' + row.description,
            actorAddress: row.author_wallet_address,
            actorUsername: row.author_username,
            actorAvatar: row.author_avatar,
          });
        }
        return result;
      };

      const { data, error } = await insert(
        imageUrls.length > 0 ? { ...row, image_urls: imageUrls } : row,
      );

      // A dropped connection says nothing about whether the row was written:
      // the insert may have landed and only its answer been lost. Ask the
      // server before calling it a failure.
      if (error && isNetworkError(error)) {
        const landed = await findRecentDuplicate(walletAddress, title, description).catch(() => null);
        if (landed) {
          attachDeviceInfo(landed.id, walletAddress, user?.username);
          return landed;
        }
      }

      // The board must keep accepting reports even where image_urls has not been
      // migrated in yet: retry on the single-attachment shape rather than losing
      // the submission. image_url already holds the first upload, so only the
      // extra attachments are dropped, and the toast says so.
      if (error && isMissingColumn(error, 'image_urls')) {
        const retry = await insert(row);
        if (retry.error) throw retry.error;
        if (imageUrls.length > 1) {
          toast.warning(_copy("copy.70db7d7e716b", { defaultValue: "Only the first attachment was saved. Attachments are still rolling out" }));
        }
        attachDeviceInfo(retry.data?.id, walletAddress, user?.username);
        return retry.data;
      }

      if (error) throw error;
      attachDeviceInfo(data?.id, walletAddress, user?.username);
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['feature-requests'] });
      queryClient.invalidateQueries({ queryKey: ['feature-requests-total-count'] });
      queryClient.invalidateQueries({ queryKey: ['feature-requests-private'] });
      // A request posted without a title is named on the server a moment
      // later; look again so the new heading replaces the repeated first line.
      for (const ms of TITLE_REFRESH_DELAYS_MS) {
        setTimeout(() => queryClient.invalidateQueries({ queryKey: [variables.isPrivate ? 'feature-requests-private' : 'feature-requests'] }), ms);
      }
      if (variables.isPrivate) {
        toast.success(_copy('features.private.posted', { defaultValue: 'Posted privately. Only you and the team can see it.' }));
        return;
      }
      toast.success(_copy("copy.27873a08f25d", { defaultValue: "Feature request submitted" }));
    },
    onError: (error) => {
      console.error('Submit feature request failed:', error);
      // The server was asked and has no copy, so it truly did not go through.
      toast.error(_copy("copy.c7ea1b9c02fb", { defaultValue: "Couldn't submit feature request" }), isNetworkError(error)
        ? { description: _copy('copy.481859b689b0', { defaultValue: 'Check your connection and try again.' }) }
        : undefined);
    },
  });
}

export function useVoteFeatureRequest() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  return useMutation({
    mutationFn: async ({ featureRequestId, voteType, currentVote }: { featureRequestId: string; voteType: 1 | -1; currentVote: number | undefined }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));

      const wallet = walletAddress.toLowerCase();

      if (currentVote === voteType) {
        // Remove vote (toggle off)
        const { error } = await supabase
          .from('feature_request_votes')
          .delete()
          .eq('feature_request_id', featureRequestId)
          .eq('wallet_address', wallet)
          .setHeader('x-wallet-address', wallet);

        if (error) throw error;
        return { action: 'removed' as const };
      } else {
        // Upsert vote
        const { error } = await supabase
          .from('feature_request_votes')
          .upsert(
            {
              feature_request_id: featureRequestId,
              wallet_address: wallet,
              vote_type: voteType,
            },
            { onConflict: 'feature_request_id,wallet_address' }
          )
          .setHeader('x-wallet-address', wallet);

        if (error) throw error;
        return { action: 'voted' as const };
      }
    },
    onMutate: async ({ featureRequestId, voteType, currentVote }) => {
      // Cancel in-flight queries
      for (const queryKey of FEATURE_ROW_KEYS) await queryClient.cancelQueries({ queryKey });
      await queryClient.cancelQueries({ queryKey: ['feature-request-votes'] });

      // Snapshot previous state
      const previousRequests = snapshotFeatureRows(queryClient);
      const previousVotes = queryClient.getQueryData(['feature-request-votes', walletAddress]);

      // Optimistically update votes map
      queryClient.setQueryData(['feature-request-votes', walletAddress], (old: Record<string, number> | undefined) => {
        const newVotes = { ...(old || {}) };
        if (currentVote === voteType) {
          delete newVotes[featureRequestId];
        } else {
          newVotes[featureRequestId] = voteType;
        }
        return newVotes;
      });

      // Optimistically update vote count + like/dislike counts wherever the row is cached
      patchFeatureRow(queryClient, featureRequestId, (fr) => {
        let voteDelta: number = voteType;
        let likeDelta = 0;
        let dislikeDelta = 0;

        if (currentVote === voteType) {
          // Toggle off
          voteDelta = -voteType as number;
          likeDelta = voteType === 1 ? -1 : 0;
          dislikeDelta = voteType === -1 ? -1 : 0;
        } else if (currentVote) {
          // Switching
          voteDelta = voteType - currentVote;
          likeDelta = voteType === 1 ? 1 : -1;
          dislikeDelta = voteType === -1 ? 1 : -1;
        } else {
          // New vote
          likeDelta = voteType === 1 ? 1 : 0;
          dislikeDelta = voteType === -1 ? 1 : 0;
        }

        return {
          ...fr,
          vote_count: fr.vote_count + voteDelta,
          like_count: Math.max(0, (fr.like_count ?? 0) + likeDelta),
          dislike_count: Math.max(0, (fr.dislike_count ?? 0) + dislikeDelta),
        };
      });

      return { previousRequests, previousVotes };
    },
    onError: (_err, _vars, context) => {
      // Rollback
      if (context?.previousRequests) {
        for (const [key, data] of context.previousRequests) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousVotes) {
        queryClient.setQueryData(['feature-request-votes', walletAddress], context.previousVotes);
      }
      toast.error(_copy("copy.485fbbcb6b0e", { defaultValue: "Vote failed. Try again." }));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['feature-request-votes'] });
      // Also refresh feature requests to pick up DB-computed like/dislike counts
      queryClient.invalidateQueries({ queryKey: ['feature-requests'], refetchType: 'none' });
    },
  });
}

export function useEditFeatureRequest() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  return useMutation({
    mutationFn: async ({ id, title, description, category, keepUrls, newFiles }: {
      id: string; title: string; description: string; category: FeatureCategory;
      /** The attachments to keep, in order. Leave out to keep them untouched. */
      keepUrls?: string[];
      /** New photos or videos added while editing. */
      newFiles?: File[];
    }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      const patch: { title: string; description: string; category: FeatureCategory; image_url?: string | null; image_urls?: string[] | null } = {
        title: title.trim(), description: description.trim(), category,
      };
      if (keepUrls || newFiles?.length) {
        const room = Math.max(0, MAX_FEATURE_ATTACHMENTS - (keepUrls?.length ?? 0));
        const added = await uploadFeatureFiles((newFiles ?? []).slice(0, room), walletAddress);
        const urls = [...(keepUrls ?? []), ...added].slice(0, MAX_FEATURE_ATTACHMENTS);
        patch.image_url = urls[0] ?? null;
        patch.image_urls = urls.length ? urls : null;
      }
      const { data, error } = await supabase
        .from('feature_requests')
        .update(patch as never)
        .eq('id', id)
        .select()
        .single()
        .setHeader('x-wallet-address', walletAddress.toLowerCase());
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      invalidateFeatureRows(queryClient);
      toast.success(_copy("copy.b8af57e311aa", { defaultValue: "Feature request updated" }));
    },
    onError: () => {
      toast.error(_copy("copy.db455cae992e", { defaultValue: "Couldn't update feature request" }));
    },
  });
}

/**
 * Accounts that can move any request to Queued or Shipped, whoever posted it.
 * Only decides who sees the controls: the database's
 * feature_request_status_editor_wallets() is the real check.
 */
// maldoteth's wallet since the 2026-11-09 move (the old one was erased).
const FEATURE_STATUS_EDITOR_WALLETS = ['0xec4e2c7417f781b35d830671f013b3b91f29ba64']; // maldoteth

export function isFeatureStatusEditor(wallet: string | null | undefined): boolean {
  return !!wallet && FEATURE_STATUS_EDITOR_WALLETS.includes(wallet.toLowerCase());
}

/** Statuses the owners set from the page: Requests, Queued, Shipped, Not feasible. */
export type EditableFeatureStatus = 'open' | 'in_progress' | 'shipped' | 'declined';

/**
 * Private requests the signed-in wallet may see: its own, or every private
 * one for the team. Public lists never carry them (row-level security).
 */
export function usePrivateFeatureRequests() {
  const { walletAddress } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  return useQuery({
    queryKey: ['feature-requests-private', wallet],
    queryFn: async () => {
      if (!wallet) return [] as FeatureRequest[];
      // is_private is newer than the generated types.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from('feature_requests')
        .select('*')
        .eq('is_private', true)
        .order('created_at', { ascending: false })
        .limit(100)
        .setHeader('x-wallet-address', wallet);
      if (error) throw error;
      return normalizeRows((data || []) as FeatureRequest[]);
    },
    enabled: !!wallet,
    staleTime: 30_000,
  });
}

/** The poster (or the team) makes a private request public, or private again. */
export function useSetFeaturePrivate() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  return useMutation({
    mutationFn: async ({ id, isPrivate }: { id: string; isPrivate: boolean }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      // set_feature_request_private is newer than the generated types.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .rpc('set_feature_request_private', { p_id: id, p_private: isPrivate })
        .setHeader('x-wallet-address', walletAddress.toLowerCase());
      if (error) throw error;
      return isPrivate;
    },
    onSuccess: (isPrivate) => {
      invalidateFeatureRows(queryClient);
      queryClient.invalidateQueries({ queryKey: ['feature-requests-private'] });
      queryClient.invalidateQueries({ queryKey: ['feature-request'] });
      toast.success(isPrivate
        ? _copy('features.private.madePrivate', { defaultValue: 'Private. Only you and the team can see it.' })
        : _copy('features.private.madePublic', { defaultValue: 'Public on Build' }));
    },
    onError: () => {
      toast.error(_copy('features.private.changeFailed', { defaultValue: "Couldn't change who sees it" }));
    },
  });
}

export function useSetFeatureStatus() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  return useMutation({
    mutationFn: async ({ id, status, note }: { id: string; status: EditableFeatureStatus; note?: string }) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      // set_feature_request_status is newer than the generated types.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .rpc('set_feature_request_status', status === 'declined'
          ? { p_id: id, p_status: status, p_note: note?.trim() || null }
          : { p_id: id, p_status: status })
        .setHeader('x-wallet-address', walletAddress.toLowerCase());
      if (error) throw error;
      return status;
    },
    onSuccess: (status) => {
      invalidateFeatureRows(queryClient);
      toast.success(
        status === 'shipped'
          ? _copy("copy.366cb56b38ce", { defaultValue: "Marked shipped" })
          : status === 'in_progress'
            ? _copy("copy.ae6a0ffbe609", { defaultValue: "Marked queued" })
            : status === 'declined'
              ? _copy("copy.79688f176607", { defaultValue: "Marked not feasible" })
            : _copy("copy.9db7b5ba03bb", { defaultValue: "Moved back to Requests" }),
      );
    },
    onError: () => {
      toast.error(_copy("copy.bb2be752e079", { defaultValue: "Couldn't change the status" }));
    },
  });
}

export function useDeleteFeatureRequest() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();

  return useMutation({
    mutationFn: async (id: string) => {
      if (!walletAddress) throw new Error(_translateCopy("copy.76d1efbeed2d", { defaultValue: "Sign in first" }));
      const { error } = await supabase
        .from('feature_requests')
        .delete()
        .eq('id', id)
        .setHeader('x-wallet-address', walletAddress.toLowerCase());
      if (error) throw error;
    },
    onSuccess: () => {
      invalidateFeatureRows(queryClient);
      toast.success(_copy("copy.be692c8e223e", { defaultValue: "Feature request deleted" }));
    },
    onError: () => {
      toast.error(_copy("copy.b500b2068ac7", { defaultValue: "Couldn't delete feature request" }));
    },
  });
}

/** Requests that carry a device snapshot. Board owners only; empty for everyone else. */
export function useFeatureDeviceInfoIds() {
  const { walletAddress } = useAuth();
  const enabled = isFeatureStatusEditor(walletAddress);
  return useQuery({
    queryKey: ['feature-device-info-ids', walletAddress],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .rpc('feature_request_device_info_ids')
        .setHeader('x-wallet-address', (walletAddress ?? '').toLowerCase());
      if (error) throw error;
      return new Set<string>(((data ?? []) as (string | { feature_request_device_info_ids: string })[])
        .map(row => (typeof row === 'string' ? row : row.feature_request_device_info_ids)));
    },
  });
}

/** One request's device snapshot, fetched when the owner opens the row. */
export function useFeatureDeviceInfo(id: string, open: boolean) {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['feature-device-info', id, walletAddress],
    enabled: open && isFeatureStatusEditor(walletAddress),
    staleTime: Infinity,
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .rpc('get_feature_request_device_info', { p_id: id })
        .setHeader('x-wallet-address', (walletAddress ?? '').toLowerCase());
      if (error) throw error;
      return (data ?? null) as Record<string, unknown> | null;
    },
  });
}
