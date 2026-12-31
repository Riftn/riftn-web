import { useCallback, useEffect, useMemo } from 'react';
import {
  useInfiniteQuery,
  useQueries,
  useQuery,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { getFollowList, getNetworkCounts, type FollowListItem } from '@/lib/api/dehub';
import type { BadgeLock } from '@/lib/staking-badges';
import { buildAvatarUrl } from '@/lib/media-url';
import { growingPage } from '@/lib/growing-page';

/**
 * The people behind the Friends, Following, Followers and Lists tabs.
 *
 * Kept in the query cache per tab, sort, search and filter, so a tab seen
 * before is there at once and only asks again, quietly, when it is old.
 */

export type NetworkSort = 'recent' | 'oldest' | 'joined' | 'az' | 'za';
export type PeopleTab = 'friends' | 'following' | 'followers';

export interface PeopleView {
  tab: PeopleTab;
  sort: NetworkSort;
  search: string;
  filter?: 'notFollowingBack' | 'notFollowedBack' | 'inactive';
}

export interface UserListItem {
  address: string;
  username?: string;
  displayName?: string;
  avatarUrl?: string;
  isVerified?: boolean;
  isFollowing?: boolean;
  followsYou?: boolean;
  isPrivate?: boolean;
  isPending?: boolean;
  /** Staked tokens for the badge — already zeroed when the holder opted out. */
  badgeBalance?: number | string | null;
  /** The tier they locked in, which can outrank what the balance earns today. */
  badgeLock?: BadgeLock | null;
  followedAt?: string;
  joinedAt?: string;
  lastPostAt?: string | null;
}

interface PeoplePage {
  users: UserListItem[];
  hasMore: boolean;
  totalCount: number | null;
}

interface ListMembers {
  /** Who was asked for: someone missing from `users` is no longer followed. */
  asked: string[];
  users: UserListItem[];
}

const PAGE_SIZE = 30;
const LIST_CHUNK = 100;
/** Shown as it is for this long; after that it is shown and checked behind. */
const FRESH_MS = 2 * 60 * 1000;
const PEOPLE = 'network-people';
const MEMBERS = 'network-list-members';
const COUNTS = 'network-counts';

const SORT_API: Record<NetworkSort, { sortBy: 'createdAt' | 'displayName' | 'joined'; sortOrder: 'asc' | 'desc' }> = {
  recent: { sortBy: 'createdAt', sortOrder: 'desc' },
  oldest: { sortBy: 'createdAt', sortOrder: 'asc' },
  joined: { sortBy: 'joined', sortOrder: 'desc' },
  az: { sortBy: 'displayName', sortOrder: 'asc' },
  za: { sortBy: 'displayName', sortOrder: 'desc' },
};

const lower = (value?: string | null) => (value || '').toLowerCase();

export function mapFollowListItem(item: FollowListItem): UserListItem {
  return {
    address: item.address,
    username: item.username,
    displayName: item.displayName || item.username,
    avatarUrl: buildAvatarUrl(item.address, item.avatarImageUrl || item.avatarUrl),
    isVerified: item.isVerified,
    isFollowing: item.isFollowing,
    followsYou: item.followsYou,
    isPrivate: item.isPrivate,
    badgeBalance: item.hideBadgeAndBalance ? 0 : item.badgeBalance,
    badgeLock: item.hideBadgeAndBalance ? null : item.badgeLock,
    followedAt: item.followedAt,
    joinedAt: item.createdAt,
    lastPostAt: item.lastPostAt,
  };
}

/** Fill in what the server leaves implied on your own lists. */
function stampOwn(rows: UserListItem[], tab: PeopleTab | 'lists'): UserListItem[] {
  return rows.map(u => ({
    ...u,
    isFollowing: tab === 'followers' ? u.isFollowing : true,
    followsYou: tab === 'followers' || tab === 'friends' ? true : u.followsYou,
  }));
}

function peopleQuery(viewer: string | null | undefined, profile: string, view: PeopleView) {
  const own = !!viewer && lower(viewer) === lower(profile);
  return {
    queryKey: [PEOPLE, lower(viewer), lower(profile), view.tab, view.sort, view.search, view.filter ?? 'all'],
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<PeoplePage> => {
      const { items, pagination } = await getFollowList(profile, view.tab, {
        ...growingPage(pageParam, PAGE_SIZE, PAGE_SIZE * 2),
        ...SORT_API[view.sort],
        ...(view.search ? { search: view.search } : {}),
        ...(view.filter ? { filter: view.filter } : {}),
      });
      const users = items.map(mapFollowListItem);
      return {
        users: own ? stampOwn(users, view.tab) : users,
        hasMore: pagination?.hasMore ?? false,
        totalCount: pagination?.totalCount ?? null,
      };
    },
    initialPageParam: 1,
    getNextPageParam: (last: PeoplePage, all: PeoplePage[]) => (last.hasMore ? all.length + 1 : undefined),
    staleTime: FRESH_MS,
    retry: false,
  };
}

/** One tab's people, page by page. */
export function useNetworkPeople(viewer: string | null | undefined, profile: string, view: PeopleView, enabled: boolean) {
  const query = useInfiniteQuery({ ...peopleQuery(viewer, profile, view), enabled: enabled && !!profile });
  const { data, fetchNextPage } = query;
  const users = useMemo(() => {
    const seen = new Set<string>();
    return (data?.pages ?? []).flatMap(p => p.users).filter(u => {
      const key = lower(u.address);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [data]);
  const loadMore = useCallback(() => fetchNextPage({ cancelRefetch: false }), [fetchNextPage]);
  return {
    users,
    totalCount: data?.pages[0]?.totalCount ?? null,
    isLoading: !data && !query.isLoadingError,
    failed: query.isLoadingError,
    error: query.isLoadingError ? query.error : null,
    retry: query.refetch,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore,
  };
}

/** Long lists meet the server's per-minute limit: a busy answer is waited out, not shown. */
const BUSY_WAITS_MS = [5_000, 10_000, 20_000, 30_000];

export async function waitOutBusy<T>(work: () => Promise<T>): Promise<T> {
  for (const wait of BUSY_WAITS_MS) {
    try {
      return await work();
    } catch (err) {
      const { httpStatus, isTimeout } = err as { httpStatus?: number; isTimeout?: boolean };
      if (!(httpStatus === 429 || (httpStatus ?? 0) >= 500 || isTimeout)) throw err;
      await new Promise(resolve => setTimeout(resolve, wait));
    }
  }
  return work();
}

/** Everyone behind a view, not only the pages scrolled to so far. */
export async function readWholeView(profile: string, view: PeopleView): Promise<string[]> {
  const found = new Set<string>();
  for (let page = 1; ; page += 1) {
    const { items, pagination } = await waitOutBusy(() => getFollowList(profile, view.tab, {
      page, limit: 100, ...SORT_API[view.sort], ...(view.search ? { search: view.search } : {}), ...(view.filter ? { filter: view.filter } : {}),
    }));
    items.forEach(item => found.add(lower(item.address)));
    if (!items.length || !pagination?.hasMore) return [...found];
  }
}

/** Reads the first page of tabs nobody has opened yet, so the first look is instant too. */
export function warmNetworkPeople(client: QueryClient, viewer: string | null | undefined, profile: string, views: PeopleView[]) {
  views.forEach(view => { void client.prefetchInfiniteQuery(peopleQuery(viewer, profile, view)); });
}

function membersQuery(viewer: string | null | undefined, listId: string, members: string[]) {
  return {
    // Not keyed by who is on the list: a new key would empty it on every change.
    queryKey: [MEMBERS, lower(viewer), listId],
    queryFn: async (): Promise<ListMembers> => {
      const users: UserListItem[] = [];
      for (let i = 0; i < members.length; i += LIST_CHUNK) {
        const { items } = await getFollowList(viewer!, 'following', {
          only: members.slice(i, i + LIST_CHUNK),
          limit: LIST_CHUNK,
        });
        users.push(...items.map(mapFollowListItem));
      }
      return { asked: members, users: stampOwn(users, 'lists') };
    },
    staleTime: FRESH_MS,
    retry: false,
  };
}

const coversAll = (data: ListMembers | undefined, members: string[]) => {
  if (!data) return false;
  const asked = new Set(data.asked);
  return members.every(m => asked.has(m));
};

/**
 * Everyone in one of your lists, loaded whole so search and sort cover all of
 * them. Taking someone off needs no request; adding someone asks behind the
 * rows already there.
 */
export function useListMembers(viewer: string | null | undefined, list: { id: string; members: string[] } | null, enabled: boolean) {
  const members = useMemo(() => list?.members ?? [], [list]);
  const on = enabled && !!viewer && members.length > 0;
  const query = useQuery({
    ...membersQuery(viewer, list?.id ?? '', members),
    enabled: on,
    staleTime: q => (coversAll(q.state.data as ListMembers | undefined, members) ? FRESH_MS : 0),
  });
  const { data, refetch } = query;
  // Someone new on the list you have open. A shorter wait alone asks nothing.
  const missing = on && !!data && !coversAll(data, members);
  useEffect(() => { if (missing) void refetch(); }, [missing, members, refetch]);
  const users = useMemo(() => {
    const inList = new Set(members);
    return (data?.users ?? []).filter(u => inList.has(lower(u.address)));
  }, [data, members]);
  return {
    users,
    complete: !on || coversAll(data, members),
    isFetching: query.isFetching,
    isLoading: on && !data && !query.isLoadingError,
    failed: on && query.isLoadingError,
    retry: query.refetch,
  };
}

/** The rows of several lists together, each person once. Someone you no longer follow has none. */
export function useListPeople(viewer: string | null | undefined, lists: { id: string; members: string[] }[]) {
  const queries = useQueries({
    queries: lists.map(list => ({ ...membersQuery(viewer, list.id, list.members), enabled: !!viewer && list.members.length > 0 })),
  });
  const users = new Map<string, UserListItem>();
  queries.forEach((query, i) => {
    const on = new Set(lists[i].members);
    query.data?.users.forEach(u => { if (on.has(lower(u.address))) users.set(lower(u.address), u); });
  });
  users.delete(lower(viewer));
  return {
    users: [...users.values()],
    /** Every list has answered for everyone on it. */
    complete: queries.every((query, i) => !lists[i].members.length || coversAll(query.data, lists[i].members)),
    isLoading: queries.some(query => query.isLoading),
    failed: queries.some(query => query.isLoadingError),
    retry: () => queries.forEach(query => { if (query.isLoadingError) void query.refetch(); }),
  };
}

export function warmListMembers(client: QueryClient, viewer: string, lists: { id: string; members: string[] }[]) {
  lists.forEach(list => { void client.prefetchQuery(membersQuery(viewer, list.id, list.members)); });
}

/** The numbers over the tabs. */
export function useNetworkCounts(viewer: string | null | undefined, profile: string, enabled: boolean) {
  return useQuery({
    queryKey: [COUNTS, lower(viewer), lower(profile)],
    queryFn: () => getNetworkCounts(profile),
    enabled: enabled && !!profile,
    staleTime: 30 * 1000,
    retry: false,
  }).data ?? null;
}

/** After a follow, unfollow or removal: new numbers now, and each tab checks itself the next time it is opened. */
export function refreshNetwork(client: QueryClient, viewer: string | null | undefined) {
  void client.invalidateQueries({ queryKey: [COUNTS, lower(viewer)] });
  void client.invalidateQueries({ queryKey: [PEOPLE, lower(viewer)], refetchType: 'none' });
  void client.invalidateQueries({ queryKey: [MEMBERS, lower(viewer)], refetchType: 'none' });
}

type PeopleData = InfiniteData<PeoplePage, number>;

/** Changes one person in every tab and list that holds them. */
export function patchPerson(client: QueryClient, viewer: string | null | undefined, address: string, patch: Partial<UserListItem>) {
  const target = lower(address);
  const apply = (users: UserListItem[]) => (users.some(u => lower(u.address) === target)
    ? users.map(u => (lower(u.address) === target ? { ...u, ...patch } : u))
    : users);
  client.setQueriesData<PeopleData>({ queryKey: [PEOPLE, lower(viewer)] }, old => old && {
    ...old,
    pages: old.pages.map(page => {
      const users = apply(page.users);
      return users === page.users ? page : { ...page, users };
    }),
  });
  client.setQueriesData<ListMembers>({ queryKey: [MEMBERS, lower(viewer)] }, old => old && { ...old, users: apply(old.users) });
}

/** Takes one person out of the given tabs of `profile`. */
export function dropPerson(client: QueryClient, viewer: string | null | undefined, profile: string, address: string, tabs: PeopleTab[]) {
  const target = lower(address);
  for (const tab of tabs) {
    client.setQueriesData<PeopleData>({ queryKey: [PEOPLE, lower(viewer), lower(profile), tab] }, old => {
      if (!old?.pages.some(page => page.users.some(u => lower(u.address) === target))) return old;
      return {
        ...old,
        pages: old.pages.map(page => ({
          ...page,
          users: page.users.filter(u => lower(u.address) !== target),
          totalCount: page.totalCount ? page.totalCount - 1 : page.totalCount,
        })),
      };
    });
  }
}

/** Takes one person out of your lists as shown (blocked: they are nobody's follow any more). */
export function dropFromLists(client: QueryClient, viewer: string | null | undefined, address: string) {
  const target = lower(address);
  client.setQueriesData<ListMembers>({ queryKey: [MEMBERS, lower(viewer)] }, old => old && {
    ...old, users: old.users.filter(u => lower(u.address) !== target),
  });
}
