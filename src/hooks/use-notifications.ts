/**
 * Notifications Hooks
 * ===================
 * React Query hooks for managing user notifications.
 */

import { useQuery, useMutation, useQueryClient, useInfiniteQuery, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useRef, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  type DeHubNotification,
  type NotificationCategory,
  type UnreadNotificationCount,
} from '@/lib/api/dehub';
import { useBrowserNotifications, getLastSeenTimestamp, setLastSeenTimestamp } from '@/hooks/use-browser-notifications';
import { fractionOfferPath } from '@/lib/fraction-post-path';
import { fractionSaleContent, notificationDisplayText } from '@/lib/notification-content';
import { acceptedFollowRows, useAcceptedFollows } from '@/lib/accepted-follow-requests';
import { buildDigest, type DigestItem } from '@/lib/notification-digest';
import { growingPage } from '@/lib/growing-page';

import { applyMarkedAllRead, rememberRead } from './notification-read-state';

// Query keys for cache management
export const notificationKeys = {
  all: ['notifications'] as const,
  lists: (wallet?: string | null) => [...notificationKeys.all, 'list', wallet?.toLowerCase() ?? null] as const,
  list: (category?: NotificationCategory, types?: string[], wallet?: string | null) =>
    [...notificationKeys.lists(wallet), category, types?.length ? [...types].sort().join(',') : null] as const,
  unreadCount: (wallet?: string | null) => [...notificationKeys.all, 'unreadCount', wallet?.toLowerCase() ?? null] as const,
};

/**
 * Warm the unfiltered first page the bell opens on (same key and fetch as
 * useNotifications with no filters), so the list is current the moment it
 * mounts. Respects the list's staleTime, so a fresh cache costs nothing.
 */
export function prefetchNotificationsList(queryClient: QueryClient, walletAddress: string | null | undefined, types?: string[]): Promise<void> {
  return queryClient.prefetchInfiniteQuery({
    queryKey: notificationKeys.list(undefined, types, walletAddress),
    queryFn: ({ pageParam = 1 }) => {
      const { page, limit } = notificationPage(pageParam as number);
      return getNotifications(page, limit, undefined, false, types, false, 'start');
    },
    initialPageParam: 1,
    staleTime: LIST_STALE_MS,
  });
}

/** 15 rows for the first paint, then 15, 30, 60, 60... */
const notificationPage = (n: number) => growingPage(n, 15, 60);
/** A list this fresh is shown as it is; older, it is shown and refreshed quietly behind. */
const LIST_STALE_MS = 5 * 60 * 1000;
/** Each tab's rows stay in memory this long after the page closes. */
const LIST_KEEP_MS = 30 * 60 * 1000;

type ListPage = Awaited<ReturnType<typeof getNotifications>>;

/**
 * A tab's first sight before its own request lands: the rows of that type
 * already loaded in the unfiltered feed, so a tab opens filled instead of on
 * a skeleton.
 */
function tabPlaceholder(queryClient: QueryClient, walletAddress: string | null | undefined, category: NotificationCategory | undefined, types: string[]) {
  const all = queryClient.getQueryData<InfiniteData<ListPage>>(notificationKeys.list(category, undefined, walletAddress));
  if (!all?.pages?.length) return undefined;
  const wanted = new Set(types);
  const items = all.pages.flatMap((p) => p?.items ?? []).filter((n) => n && wanted.has(n.type));
  if (!items.length) return undefined;
  const placeholder: ListPage = { items, totalCount: items.length, hasMore: false };
  return { pages: [placeholder], pageParams: [1] } satisfies InfiniteData<ListPage>;
}

/**
 * Hook to fetch notifications with infinite scroll
 * @param category - Optional category filter (engagement, social, monetization, content, system)
 * @param types - Optional exact-type filter backing the per-type tabs. Applied
 *   server-side, so a tab no longer depends on its rows happening to fall inside
 *   the first page of an unfiltered feed.
 * @param options.notifyOnNew - Whether newly arrived unread rows raise a browser
 *   notification. Defaults to true for an unfiltered feed. Set it false on a
 *   second instance so a page that runs both a filtered and an unfiltered query
 *   does not announce the same row twice.
 */
export function useNotifications(
  category?: NotificationCategory,
  types?: string[],
  options?: {
    notifyOnNew?: boolean;
    /** List what the reader's notification filters held back. Fetched only while enabled. */
    filtered?: boolean;
    enabled?: boolean;
  },
) {
  const { isAuthenticated, walletAddress } = useAuth();
  const { t } = useTranslation();
  const { showNotification } = useBrowserNotifications();
  const prevIdsRef = useRef<Set<string>>(new Set());

  const queryClient = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: options?.filtered ? [...notificationKeys.list(category, types, walletAddress), 'filtered'] : notificationKeys.list(category, types, walletAddress),
    queryFn: async ({ pageParam }) => {
      const index = typeof pageParam === 'number' ? pageParam : pageParam.index;
      const cursor = typeof pageParam === 'number' ? (index === 1 ? 'start' : undefined) : pageParam.cursor;
      const { page, limit } = notificationPage(index);
      return getNotifications(page, limit, category, false, types, !!options?.filtered, cursor);
    },
    placeholderData: types?.length && !options?.filtered ? () => tabPlaceholder(queryClient, walletAddress, category, types) : undefined,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.hasMore) {
        const index = allPages.length + 1;
        return lastPage.nextCursor ? { index, cursor: lastPage.nextCursor } : index;
      }
      return undefined;
    },
    initialPageParam: 1 as number | { index: number; cursor: string },
    enabled: isAuthenticated && (options?.enabled ?? true),
    staleTime: LIST_STALE_MS,
    gcTime: LIST_KEEP_MS,
    refetchInterval: 5 * 60 * 1000,
  });

  // Flatten pages into single array, filtering out any undefined items
  // A row can slide onto the next page while the reader scrolls (a new one
  // pushes everything down), so a row already listed is not listed twice.
  const accepted = useAcceptedFollows(walletAddress);
  const notifications = useMemo(() => {
    const seen = new Set<string>();
    const rows = applyMarkedAllRead(queryClient, walletAddress, (query.data?.pages ?? [])
      .flatMap((page) => page?.items || [])
      .filter((item): item is DeHubNotification => {
        if (!item?.id || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      }));
    return acceptedFollowRows(rows, accepted);
  }, [query.data, queryClient, walletAddress, accepted]);
  const processedData = useRef<typeof query.data>();
  const initialized = useRef(false);

  // Never announce from a filtered feed: it returns a different slice of the
  // same data, so with a tab active every row absent from the previously seen
  // set looks "new" — switching to Tips would fire a desktop notification per
  // tip already sitting in the list.
  const notifyOnNew = (options?.notifyOnNew ?? true) && !types?.length && !options?.filtered;

  // Trigger browser notifications for newly arrived unread items.
  //
  // Collected first, announced once. The feed is polled every five minutes, so
  // a pile-up is the normal case rather than the exception: nine things
  // happening between two polls used to raise nine cards, and the reader
  // dismissed eight of them to read the ninth. One card describing the pile is
  // what they were going to reconstruct anyway.
  useEffect(() => {
    if (!notifyOnNew) return;
    if (!query.data || processedData.current === query.data) return;
    processedData.current = query.data;
    const lastSeen = getLastSeenTimestamp();
    const isFirstLoad = !initialized.current;
    initialized.current = true;

    const arrived: { at: number; id: string; offerPath?: string | null; item: DigestItem }[] = [];

    for (const n of notifications) {
      if (prevIdsRef.current.has(n.id)) continue;
      // On first load, just populate the set without showing notifications
      if (!isFirstLoad && !n.read) {
        const createdAt = new Date(n.createdAt || 0).getTime();
        if (createdAt > lastSeen) {
          arrived.push({
            at: createdAt,
            id: n.id,
            offerPath: n.type === 'fraction_offer' ? fractionOfferPath(n.tokenId, n) : null,
            item: {
              from: n.actorUsername || undefined,
              text: fractionSaleContent(n, t) ?? notificationDisplayText(n.type, n.content ?? ''),
              avatar: n.actorAvatar || undefined,
            },
          });
        }
      }
    }

    // The API hands these back newest-first; a digest quotes the newest line,
    // so it needs them the other way round.
    arrived.sort((a, b) => a.at - b.at);
    const newest = arrived[arrived.length - 1];

    if (arrived.length === 1 && newest) {
      const path = newest.offerPath;
      showNotification(
        newest.item.from || 'Riftn',
        newest.item.text || '',
        newest.item.avatar,
        newest.id,
        path ? () => window.location.assign(path) : undefined,
      );
    } else if (arrived.length > 1 && newest) {
      const digest = buildDigest(arrived.map((a) => a.item));
      const who = digest.otherNames > 0
        ? t('digest.andOthers', { names: digest.names.join(', '), count: digest.otherNames })
        : digest.names.join(', ') || t('digest.someone', 'Someone');
      showNotification(
        'Riftn',
        t('notifications.burstBody', '{{count}} new notifications from {{who}}', {
          count: arrived.length,
          who,
        }),
        newest.item.avatar,
        // Keyed on the newest row so a later burst replaces this card rather
        // than stacking behind it, but a re-render of the same burst cannot
        // raise it twice.
        `dehub-burst-${newest.id}`,
      );
    }

    // Update refs
    prevIdsRef.current = new Set(notifications.map(n => n.id));
    // Only fetched rows advance the watermark; rendering must not acknowledge
    // notifications that the next fetch has not returned yet.
    setLastSeenTimestamp(notifications.reduce((latest, n) =>
      Math.max(latest, new Date(n.createdAt || 0).getTime() || 0), lastSeen));
  }, [query.data, notifications, showNotification, notifyOnNew, t]);

  return {
    notifications,
    isLoading: query.isLoading,
    isLoadingError: query.isLoadingError,
    error: query.error,
    fetchNextPage: query.fetchNextPage,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    /** Showing the All feed's rows of this type while the tab's own request runs. */
    isPlaceholderData: query.isPlaceholderData,
    refetch: query.refetch,
  };
}

/**
 * Hook to get unread notification count with category breakdown
 */
export function useUnreadNotificationCount() {
  const { isAuthenticated, walletAddress } = useAuth();

  return useQuery({
    queryKey: notificationKeys.unreadCount(walletAddress),
    queryFn: getUnreadNotificationCount,
    enabled: isAuthenticated,
    staleTime: 2 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000, // Poll every 5 minutes
  });
}

/**
 * Hook for marking a single notification as read
 */
export function useMarkNotificationAsRead() {
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const currentWallet = useRef(walletAddress);
  currentWallet.current = walletAddress;

  return useMutation({
    mutationFn: (notificationId: string) => markNotificationAsRead(notificationId),
    onMutate: async (notificationId) => {
      const countKey = notificationKeys.unreadCount(walletAddress);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: notificationKeys.lists(walletAddress) }),
        queryClient.cancelQueries({ queryKey: countKey }),
      ]);
      if (currentWallet.current !== walletAddress) throw new Error('Account changed');

      const previousLists = queryClient.getQueriesData<{ pages: { items: DeHubNotification[] }[] }>(
        { queryKey: notificationKeys.lists(walletAddress) },
      );
      const previousCount = queryClient.getQueryData<UnreadNotificationCount>(notificationKeys.unreadCount(walletAddress));

      // Locate the row so we only decrement the count when it was actually unread
      let target: DeHubNotification | undefined;
      for (const [, data] of previousLists) {
        target = data?.pages?.flatMap((page) => page?.items || []).find((n) => n?.id === notificationId);
        if (target) break;
      }

      // Optimistically flag the row as read in every cached list (all category filters)
      const patched = queryClient.setQueriesData<{ pages: { items: DeHubNotification[] }[] }>(
        { queryKey: notificationKeys.lists(walletAddress) },
        (old) => old ? {
          ...old,
          pages: old.pages.map((page) => page ? {
            ...page,
            items: (page.items || []).map((n) => n?.id === notificationId ? { ...n, read: true } : n),
          } : page),
        } : old,
      );

      // Optimistically decrement the unread count for that notification's category
      let optimisticCount: UnreadNotificationCount | undefined;
      if (target && !target.read && previousCount) {
        optimisticCount = queryClient.setQueryData<UnreadNotificationCount>(countKey, {
          total: Math.max(0, previousCount.total - 1),
          byCategory: {
            ...previousCount.byCategory,
            [target.category]: Math.max(0, (previousCount.byCategory[target.category] || 0) - 1),
          },
        });
      }

      // Query may structurally share rows. Track the objects it actually
      // stored, so a failed read cannot replace a later refresh or another row.
      const changed = new Set<DeHubNotification>();
      for (const [key, data] of patched) {
        const before = previousLists.find(([oldKey]) => oldKey === key)?.[1];
        data?.pages.forEach((page, i) => page?.items?.forEach((row, j) => {
          if (row?.id === notificationId && !before?.pages[i]?.items[j]?.read) changed.add(row);
        }));
      }
      return { changed, previousCount, optimisticCount, walletAddress };
    },
    onError: (_err, _notificationId, context) => {
      if (!context) return;
      queryClient.setQueriesData<InfiniteData<ListPage>>(
        { queryKey: notificationKeys.lists(context.walletAddress) },
        old => old && ({
          ...old,
          pages: old.pages.map(page => page && ({
            ...page,
            items: page.items.map(row => context.changed.has(row) ? { ...row, read: false } : row),
          })),
        }),
      );
      const key = notificationKeys.unreadCount(context.walletAddress);
      if (context.optimisticCount && queryClient.getQueryData(key) === context.optimisticCount) {
        queryClient.setQueryData(key, context.previousCount);
      }
    },
    onSettled: (_data, error, _id, context) => {
      if (!context) return;
      // Reconcile ambiguous failures with the server. A successful read
      // only needs a count refresh because grouped rows can represent many events.
      queryClient.invalidateQueries({
        queryKey: notificationKeys.lists(context.walletAddress),
        refetchType: error ? 'active' : 'none',
      });
      queryClient.invalidateQueries({ queryKey: notificationKeys.unreadCount(context.walletAddress) });
    },
  });
}

/** Live refreshes hold off while this is writing; see useNotificationRealtime. */
export const MARK_ALL_READ_KEY = [...notificationKeys.all, 'markAllRead'] as const;

/**
 * Hook for marking all notifications as read
 * @param category - Optional: Only mark notifications in this category as read
 */
export function useMarkAllNotificationsAsRead() {
  const { walletAddress } = useAuth();
  const queryClient = useQueryClient();
  const currentWallet = useRef(walletAddress);
  currentWallet.current = walletAddress;

  return useMutation({
    mutationKey: MARK_ALL_READ_KEY,
    mutationFn: (category?: NotificationCategory) => markAllNotificationsAsRead(category),
    onMutate: async (category) => {
      // Lists and count both go to read at once. The per-type tab counts are
      // worked out from the loaded rows, so zeroing only the total left every
      // tab showing its old number until the write and a full refetch landed.
      await Promise.all([
        queryClient.cancelQueries({ queryKey: notificationKeys.lists(walletAddress) }),
        queryClient.cancelQueries({ queryKey: notificationKeys.unreadCount(walletAddress) }),
      ]);
      if (currentWallet.current !== walletAddress) throw new Error('Account changed');
      const previousCount = queryClient.getQueryData<UnreadNotificationCount>(notificationKeys.unreadCount(walletAddress));
      const previousLists = queryClient.getQueriesData<{ pages: { items: DeHubNotification[] }[] }>(
        { queryKey: notificationKeys.lists(walletAddress) },
      );
      const rows = previousLists.flatMap(([, data]) => data?.pages.flatMap(page => page?.items ?? []) ?? []);
      const undo = category ? undefined : rememberRead(queryClient, walletAddress, rows);
      if (previousCount) queryClient.setQueryData<UnreadNotificationCount>(notificationKeys.unreadCount(walletAddress), category ? {
        total: Math.max(0, previousCount.total - (previousCount.byCategory[category] || 0)),
        byCategory: { ...previousCount.byCategory, [category]: 0 },
      } : {
        total: 0,
        byCategory: { engagement: 0, social: 0, monetization: 0, content: 0, messages: 0, system: 0 },
      });
      queryClient.setQueriesData<{ pages: { items: DeHubNotification[] }[] }>(
        { queryKey: notificationKeys.lists(walletAddress) },
        (old) => old ? {
          ...old,
          pages: old.pages.map((page) => page ? {
            ...page,
            items: (page.items || []).map((n) => n && !n.read && (!category || n.category === category) ? { ...n, read: true } : n),
          } : page),
        } : old,
      );
      return { previousCount, previousLists, undo, walletAddress };
    },
    onError: (_err, category, context) => {
      // Undo only the affected rows. A live refresh may have added others.
      if (!context) return;
      context.undo?.();
      for (const [key, data] of context.previousLists) {
        const unread = new Set(data?.pages.flatMap(page => page.items.filter(n => n && !n.read).map(n => n.id)));
        queryClient.setQueryData<InfiniteData<ListPage>>(key, old => old && ({
          ...old,
          pages: old.pages.map(page => ({
            ...page,
            items: page.items.map(n => n && unread.has(n.id) && (!category || n.category === category)
              ? { ...n, read: false } : n),
          })),
        }));
      }
      const countKey = notificationKeys.unreadCount(context.walletAddress);
      if (context.previousCount !== undefined) queryClient.setQueryData(countKey, context.previousCount);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

// Re-export types for convenience
export type { DeHubNotification, NotificationCategory, UnreadNotificationCount };
