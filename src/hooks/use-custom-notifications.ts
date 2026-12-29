/**
 * Custom Notifications Hook
 * =========================
 * Fetches platform-specific notifications (e.g., feature request likes)
 * from the custom_notifications table and exposes them as DeHubNotification-shaped objects.
 */

import { useRef } from 'react';
import { applyMarkedAllRead, rememberRead } from './notification-read-state';
import { type InfiniteData, type QueryClient, useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { withWalletHeader } from '@/lib/supabase-wallet-client';
import { useAuth } from '@/contexts/AuthContext';
import type { DeHubNotification } from '@/lib/api/dehub/notifications';

// Keyed by wallet so switching accounts cannot serve the previous one's rows
// from cache — these queries are scoped by a request header, not by a session
// the query client knows about.
export const customNotificationKeys = {
  all: ['custom-notifications'] as const,
  list: (walletAddress?: string | null) =>
    [...customNotificationKeys.all, 'list', walletAddress?.toLowerCase() ?? null] as const,
  requestHistory: (walletAddress?: string | null) =>
    [...customNotificationKeys.all, 'request-history', walletAddress?.toLowerCase() ?? null] as const,
  unreadCount: (walletAddress?: string | null) =>
    [...customNotificationKeys.all, 'unread', walletAddress?.toLowerCase() ?? null] as const,
  /** Unread community rows, grouped by the community they belong to. */
  communityUnread: (walletAddress?: string | null) =>
    [...customNotificationKeys.all, 'community-unread', walletAddress?.toLowerCase() ?? null] as const,
};

/** One-tap reactions, read apart from the rows that say something. */
const CUSTOM_LIKE_TYPES = [
  'feature_request_like', 'feature_request_comment_like',
  'generation_like', 'generation_comment_like',
  'governance_like', 'governance_comment_like',
];

interface CustomNotificationRow {
  id: string;
  recipient_address: string;
  actor_address: string;
  actor_username: string | null;
  actor_avatar: string | null;
  type: string;
  content: string;
  reference_id: string | null;
  reference_title: string | null;
  /** The comment a row is about, where its type has one. */
  reference_comment_id: string | null;
  read: boolean;
  created_at: string;
}

/** Fraction rows name a post by its number; that is what a tap on them opens. */
function referencedPost(row: Pick<CustomNotificationRow, 'type' | 'reference_id'>): number | undefined {
  return row.type?.startsWith('fraction_') && /^[1-9]\d{0,14}$/.test(row.reference_id ?? '') ? Number(row.reference_id) : undefined;
}

/**
 * Convert a custom notification row to a DeHubNotification shape
 * so it integrates seamlessly into the existing notification UI.
 */
function toDeHubNotification(row: CustomNotificationRow): DeHubNotification {
  return {
    _id: `custom_${row.id}`,
    id: `custom_${row.id}`,
    address: row.recipient_address,
    type: row.type as any,
    category: 'engagement',
    content: row.content,
    read: row.read,
    createdAt: row.created_at,
    updatedAt: row.created_at,
    actorAddress: row.actor_address,
    actorUsername: row.actor_username || undefined,
    actorAvatar: row.actor_avatar || undefined,
    // Store reference data for navigation
    tokenId: referencedPost(row),
    tokenTitle: row.reference_title || undefined,
    // Custom field to identify this as a custom notification
    ...(row.reference_id ? { _customReferenceId: row.reference_id } : {}),
    ...(row.reference_title ? { _customReferenceTitle: row.reference_title } : {}),
    // Its own field rather than the API's `commentId`, which is a number: these
    // ids are uuids, and widening the API type to string|number would put the
    // burden on every existing reader of it.
    ...(row.reference_comment_id ? { _customCommentId: row.reference_comment_id } : {}),
  } as DeHubNotification & {
    _customReferenceId?: string;
    _customReferenceTitle?: string;
    _customCommentId?: string;
  };
}

/**
 * The one read of `custom_notifications`.
 *
 * Every surface that shows these rows — the bell, and the Communities page's
 * Activity tab and badges — is a projection of this single query rather than a
 * fetch of its own, so the two can never disagree about what is unread or which
 * community a row belongs to. Callers that want a slice pass a `select`; the
 * query key is identical, so they share the cache entry and the request.
 */
export function customNotificationListOptions(walletAddress: string | null | undefined, isAuthenticated: boolean) {
  return {
    queryKey: customNotificationKeys.list(walletAddress),
    queryFn: async ({ client }: { client: QueryClient }) => {
      // RLS on custom_notifications matches recipient_address against
      // get_request_wallet_address(), which reads the x-wallet-address header.
      // Without withWalletHeader that function sees nothing and the policy
      // matches no rows — the query succeeds and returns an empty list, so the
      // Features and Communities tabs looked permanently empty rather than
      // broken. The explicit recipient filter is belt-and-braces alongside it.
      //
      // Likes come in bursts: dozens on one evening filled the whole page and
      // every reply and status change dropped off the bell. They get a page of
      // their own, so they can only push out other likes.
      const page = (likes: boolean) => {
        const query = supabase
          .from('custom_notifications')
          .select('*')
          .eq('recipient_address', walletAddress!.toLowerCase());
        return withWalletHeader(
          (likes ? query.in('type', CUSTOM_LIKE_TYPES) : query.not('type', 'in', `(${CUSTOM_LIKE_TYPES.join(',')})`))
            .order('created_at', { ascending: false })
            .limit(likes ? 50 : 100),
          walletAddress!,
        );
      };
      const answers = await Promise.all([page(false), page(true)]);
      const failed = answers.find((answer) => answer.error);
      if (failed) throw failed.error;
      const data = answers
        .flatMap((answer) => (answer.data ?? []) as CustomNotificationRow[])
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
      return applyMarkedAllRead(client, walletAddress, data.map(toDeHubNotification));
    },
    enabled: isAuthenticated && !!walletAddress,
    staleTime: 2 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  };
}

export function useCustomNotifications() {
  const { isAuthenticated, walletAddress } = useAuth();

  const query = useQuery(customNotificationListOptions(walletAddress, isAuthenticated));

  return {
    customNotifications: query.data || [],
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

/** Named rows, however old: a row put aside has to outlive the bell's first page. */
export async function fetchCustomNotificationsById(walletAddress: string, ids: string[]): Promise<DeHubNotification[]> {
  if (!ids.length) return [];
  const { data, error } = await withWalletHeader(
    supabase
      .from('custom_notifications')
      .select('*')
      .eq('recipient_address', walletAddress.toLowerCase())
      .in('id', ids.map((id) => id.replace('custom_', ''))),
    walletAddress,
  );
  if (error) throw error;
  return ((data ?? []) as CustomNotificationRow[]).map(toDeHubNotification);
}

const REQUEST_HISTORY_PAGE_SIZE = 30;
type RequestHistoryCursor = Pick<CustomNotificationRow, 'created_at' | 'id'>;

export function useRequestNotificationHistory(enabled: boolean, types: string[]) {
  const { isAuthenticated, walletAddress } = useAuth();

  return useInfiniteQuery({
    queryKey: customNotificationKeys.requestHistory(walletAddress),
    enabled: enabled && isAuthenticated && !!walletAddress,
    initialPageParam: null as RequestHistoryCursor | null,
    queryFn: async ({ pageParam, client }) => {
      const query = supabase
        .from('custom_notifications')
        .select('*')
        .eq('recipient_address', walletAddress!.toLowerCase())
        .in('type', types)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(REQUEST_HISTORY_PAGE_SIZE + 1);
      if (pageParam) {
        const { created_at, id } = pageParam;
        query.or(`created_at.lt."${created_at}",and(created_at.eq."${created_at}",id.lt.${id})`);
      }
      const { data, error } = await withWalletHeader(query, walletAddress!);
      if (error) throw error;

      const rows = (data as CustomNotificationRow[]).slice(0, REQUEST_HISTORY_PAGE_SIZE);
      const last = rows.at(-1);
      return {
        rows: applyMarkedAllRead(client, walletAddress, rows.map(toDeHubNotification)),
        next: last && data.length > rows.length ? { created_at: last.created_at, id: last.id } : null,
      };
    },
    getNextPageParam: (lastPage) => lastPage.next ?? undefined,
    staleTime: 2 * 60 * 1000,
  });
}

export function useCustomUnreadCount() {
  const { isAuthenticated, walletAddress } = useAuth();

  return useQuery({
    queryKey: customNotificationKeys.unreadCount(walletAddress),
    queryFn: async () => {
      const { count, error } = await withWalletHeader(
        supabase
          .from('custom_notifications')
          .select('*', { count: 'exact', head: true })
          .eq('recipient_address', walletAddress!.toLowerCase())
          .eq('read', false),
        walletAddress!,
      );

      if (error) throw error;
      return count || 0;
    },
    enabled: isAuthenticated && !!walletAddress,
    staleTime: 2 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
    // Keep polling while the tab is hidden. useStageAlerts rides this count to
    // raise "starting soon", and its OS-notification branch fires only when
    // document.hidden — but with background refetch off (the TanStack v5
    // default) the count could never rise in exactly that state, so the
    // hidden-tab alert was unreachable by construction. One HEAD request per
    // five minutes is what it costs.
    refetchIntervalInBackground: true,
  });
}

export function useMarkCustomNotificationAsRead() {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const listKey = customNotificationKeys.list(walletAddress);
  const countKey = customNotificationKeys.unreadCount(walletAddress);

  return useMutation({
    mutationFn: async (notificationId: string) => {
      // Strip the 'custom_' prefix to get the real DB id
      const dbId = notificationId.replace('custom_', '');
      // Same header requirement as the reads — without it the UPDATE matches no
      // rows under RLS and resolves without an error, so the row silently
      // reappeared as unread on the next refetch.
      const { error } = await withWalletHeader(
        supabase
          .from('custom_notifications')
          .update({ read: true })
          .eq('id', dbId),
        walletAddress!,
      );
      if (error) throw error;
    },
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: customNotificationKeys.all });

      const previousList = queryClient.getQueryData<DeHubNotification[]>(listKey);
      const previousCount = queryClient.getQueryData<number>(countKey);
      const target = previousList?.find((n) => n.id === notificationId);

      // Optimistically flag the row as read and decrement the unread count
      queryClient.setQueryData<DeHubNotification[]>(listKey, (old) =>
        old?.map((n) => n.id === notificationId ? { ...n, read: true } : n));
      if (target && !target.read && typeof previousCount === 'number') {
        queryClient.setQueryData<number>(countKey, Math.max(0, previousCount - 1));
      }

      return { previousList, previousCount };
    },
    onError: (_err, _notificationId, context) => {
      // Rollback on error
      if (context?.previousList !== undefined) {
        queryClient.setQueryData(listKey, context.previousList);
      }
      if (context?.previousCount !== undefined) {
        queryClient.setQueryData(countKey, context.previousCount);
      }
    },
    onSettled: () => {
      // Caches already patched optimistically — mark stale without refetching.
      // The Communities page's count is a query of its own, so it does refetch:
      // a row read here is a row off that badge too.
      queryClient.invalidateQueries({ queryKey: customNotificationKeys.all, refetchType: 'none' });
      queryClient.invalidateQueries({ queryKey: customNotificationKeys.requestHistory(walletAddress) });
      queryClient.invalidateQueries({ queryKey: customNotificationKeys.communityUnread(walletAddress) });
    },
  });
}

export function useMarkAllCustomNotificationsAsRead() {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const listKey = customNotificationKeys.list(walletAddress);
  const countKey = customNotificationKeys.unreadCount(walletAddress);

  const currentWallet = useRef(walletAddress);
  currentWallet.current = walletAddress;
  const historyKey = customNotificationKeys.requestHistory(walletAddress);
  type History = InfiniteData<{ rows: DeHubNotification[] }>;

  return useMutation({
    mutationFn: async () => {
      const { error } = await withWalletHeader(
        supabase
          .from('custom_notifications')
          .update({ read: true })
          .eq('recipient_address', walletAddress!.toLowerCase())
          .eq('read', false),
        walletAddress!,
      );
      if (error) throw error;
    },
    onMutate: async () => {
      await Promise.all([listKey, countKey, historyKey].map(queryKey => queryClient.cancelQueries({ queryKey })));
      if (!walletAddress || currentWallet.current !== walletAddress) throw new Error('Account changed');

      const previousList = queryClient.getQueryData<DeHubNotification[]>(listKey);
      const previousCount = queryClient.getQueryData<number>(countKey);

      const history = queryClient.getQueryData<History>(historyKey);
      const rows = [...(previousList ?? []), ...(history?.pages.flatMap(page => page.rows) ?? [])];
      const undo = rememberRead(queryClient, walletAddress, rows);
      queryClient.setQueryData<History>(historyKey, old => old && ({
        ...old,
        pages: old.pages.map(page => ({ ...page, rows: applyMarkedAllRead(queryClient, walletAddress, page.rows) })),
      }));
      queryClient.setQueryData<DeHubNotification[]>(listKey, (old) =>
        old?.map((n) => n.read ? n : { ...n, read: true }));
      if (previousCount !== undefined) queryClient.setQueryData<number>(countKey, 0);

      return { undo, previousCount, rows, listKey, historyKey, countKey };
    },
    onError: (_err, _variables, context) => {
      if (!context) return;
      context.undo?.();
      const unread = new Set(context.rows.filter(n => !n.read).map(n => n.id));
      const restore = (n: DeHubNotification) => unread.has(n.id) ? { ...n, read: false } : n;
      queryClient.setQueryData<DeHubNotification[]>(context.listKey, old => old?.map(restore));
      queryClient.setQueryData<History>(context.historyKey, old => old && ({
        ...old,
        pages: old.pages.map(page => ({ ...page, rows: page.rows.map(restore) })),
      }));
      if (context.previousCount !== undefined) queryClient.setQueryData(context.countKey, context.previousCount);
    },
    onSettled: (_data, _error, _variables, context) => {
      // A realtime ping may have fetched an old total while the write was pending.
      if (context) void queryClient.invalidateQueries({ queryKey: context.countKey });
      // The Communities page's count is a query of its own, so it does refetch:
      // a row read here is a row off that badge too.
      queryClient.invalidateQueries({ queryKey: customNotificationKeys.all, refetchType: 'none' });
      queryClient.invalidateQueries({ queryKey: customNotificationKeys.requestHistory(walletAddress) });
      queryClient.invalidateQueries({ queryKey: customNotificationKeys.communityUnread(walletAddress) });
    },
  });
}
