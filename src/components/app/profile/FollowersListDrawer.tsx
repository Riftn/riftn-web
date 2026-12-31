import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { memo, useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react';
import { useNextPageAhead } from '@/hooks/use-next-page-ahead';
import { askSignIn } from '@/lib/ask-sign-in';
import { personMenu } from '@/lib/item-menu';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import Search from '@/components/ui/cut-icons/search';
import X from '@/components/ui/cut-icons/close';
import MoreVertical from '@/components/ui/cut-icons/morevertical';
import SortIcon from '@/components/ui/cut-icons/sort';
import Back from '@/components/ui/cut-icons/back';
import Next from '@/components/ui/cut-icons/next';
import Check from '@/components/ui/cut-icons/check';
import ProfileIcon from '@/components/ui/cut-icons/profile';
import MessagesIcon from '@/components/ui/cut-icons/messages';
import SaveIcon from '@/components/ui/cut-icons/save';
import LikeIcon from '@/components/ui/cut-icons/like';
import MuteIcon from '@/components/ui/cut-icons/mute';
import UnfollowIcon from '@/components/ui/cut-icons/unfollow';
import BlockedIcon from '@/components/ui/cut-icons/blocked';
import ReportIcon from '@/components/ui/cut-icons/report';
import DeleteIcon from '@/components/ui/cut-icons/delete';
import CopyIcon from '@/components/ui/cut-icons/copy';
import LookIcon from '@/components/ui/cut-icons/appearance';
import MergeIcon from '@/components/ui/cut-icons/migrate';
import PeopleIcon from '@/components/ui/cut-icons/add-account';
import MinusIcon from '@/components/ui/cut-icons/minus';
import LinkIcon from '@/components/ui/cut-icons/link';
import ShareIcon from '@/components/ui/cut-icons/share';
import PostIcon from '@/components/ui/cut-icons/edit';
import { AnimatePresence } from 'framer-motion';
import { PanelOnPage, PanelSheet } from '@/components/app/page-kit/PanelSheet';
import { CleanUpBar, useFollowingCleanUp } from '@/components/app/profile/FollowingCleanUp';
import { formatRelativeTime } from '@/i18n/date-locale';
import { ListBroadcastSheet, WaitingBroadcasts } from '@/components/app/profile/ListBroadcastSheet';
import { ListInviteSheet } from '@/components/app/profile/ListInviteSheet';
import { ListLookSheet, ListPeopleSheet, ListTile, MergeListsSheet } from '@/components/app/profile/ListManageSheets';

import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { GlassFilterRow } from '@/components/app/feeds/GlassFilterRow';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';
import { PageTabs } from '@/components/app/page-kit/PageKit';
import {
  getFollowList,
  followUser,
  followUsersBatch,
  removeFollower,
  blockUser,
  type FollowListItem,
  type FollowBatchResult,
} from '@/lib/api/dehub';
import { openHidePerson } from '@/lib/hide-person';
import { useFollowOverrides, toggleFollowFor, markFollowedFor } from '@/hooks/use-follow';
import { useAuth } from '@/contexts/AuthContext';
import { useReauthHandler } from '@/hooks/use-reauth-handler';
import { useListInvites } from '@/hooks/use-list-invites';
import { closeListInvite } from '@/lib/api/dehub/list-invites';
import { useFollowGroups, MAX_GROUPS, MAX_GROUP_NAME, FAVORITES_GROUP_ID, type FollowGroup } from '@/hooks/use-follow-groups';
import { useListLooks } from '@/lib/follow-group-looks';
import { storageImage } from '@/lib/media-url';
import {
  dropFromLists,
  dropPerson,
  mapFollowListItem,
  patchPerson,
  refreshNetwork,
  useListMembers,
  useNetworkCounts,
  useNetworkPeople,
  warmListMembers,
  warmNetworkPeople,
  type NetworkSort,
  type PeopleTab,
  type PeopleView,
  type UserListItem,
} from '@/hooks/use-network-people';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { openDmDock } from '@/hooks/use-dm-dock';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { AppState, type AppStateAction } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';
import { FollowBackAllButton, FollowBackAllSheet, type FollowBackAllStage } from '@/components/app/profile/FollowBackAllSheet';
import { ReportModal } from '@/components/app/modals/ReportModal';
import { playFollowBackChime } from '@/lib/follow-back-chime';
import { BadgedName } from '@/components/app/BadgedName';
import { formatCount } from '@/lib/format-count';
import { profilePath } from '@/lib/profile-path';
import { personName, personHandle } from '@/lib/person-name';
import { errorLine } from '@/lib/error-line';

/** Lists read ahead while the Lists tab is open, so opening one is instant. */
const WARM_LISTS = 6;
const FOLLOW_BACK_ALL_REVEAL_THRESHOLD = 2;
const BULK_FOLLOW_CONCURRENCY = 4;
const BULK_FOLLOW_BATCH_SIZE = 50;

export type NetworkTab = 'friends' | 'following' | 'followers' | 'lists';
type NetworkFilter = 'all' | 'inactive' | 'notBack';
type DisplayTab = NetworkTab | 'notBack';

/** @riftn: every member follows it, so its list opens on the earliest members. */
const OFFICIAL_ACCOUNT_ADDRESS = '0x06da979225262715ed57449d0573329a1e685140';
/** The sort a person picks is remembered on this device for every list. */
const SORT_STORAGE_KEY = 'riftn.networkSort.v1';
const SORTS: NetworkSort[] = ['recent', 'oldest', 'joined', 'az', 'za'];
const SORT_LABELS: Record<NetworkSort, [string, string]> = {
  recent: ['network.sortRecent', 'Recently followed'],
  oldest: ['network.sortOldest', 'Oldest followed'],
  joined: ['network.sortJoined', 'Recently joined Riftn'],
  az: ['network.sortAz', 'A to Z'],
  za: ['network.sortZa', 'Z to A'],
};
function readSavedSort(): NetworkSort | null {
  try {
    const raw = localStorage.getItem(SORT_STORAGE_KEY);
    return raw && (SORTS as string[]).includes(raw) ? (raw as NetworkSort) : null;
  } catch {
    return null;
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return errorLine(error);
  if (typeof error === 'object' && error !== null) {
    const value = error as { message?: unknown; error?: unknown };
    if (typeof value.message === 'string') return value.message;
    if (typeof value.error === 'string') return value.error;
  }
  return String(error);
}

interface FollowersListDrawerProps {
  inline?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileAddress: string;
  /** The tab it opens on. */
  listType: NetworkTab;
  /** Opened from a grouped follow notification: how many followers are new. */
  newCount?: number;
  /** Usernames the notification named, so they are marked wherever they sort. */
  newUsernames?: string[];
}

function nameOf(user: UserListItem) {
  return personName(user);
}

/** Client order for a list's members, which are all loaded at once. */
function sortLocally(users: UserListItem[], sort: NetworkSort): UserListItem[] {
  const byTime = (v?: string) => (v ? Date.parse(v) || 0 : 0);
  const out = [...users];
  switch (sort) {
    case 'recent': return out.sort((a, b) => byTime(b.followedAt) - byTime(a.followedAt));
    case 'oldest': return out.sort((a, b) => byTime(a.followedAt) - byTime(b.followedAt));
    case 'joined': return out.sort((a, b) => byTime(b.joinedAt) - byTime(a.joinedAt));
    case 'az': return out.sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    case 'za': return out.sort((a, b) => nameOf(b).localeCompare(nameOf(a)));
  }
}

interface NetworkRowProps {
  user: UserListItem;
  isNew: boolean;
  isSelf: boolean;
  /** Friends and Followers all follow you, so the line only shows elsewhere. */
  showFollowsYou: boolean;
  followDisabled: boolean;
  onUserClick: (user: UserListItem) => void;
  onFollowToggle: (user: UserListItem) => void;
  onMenu: (user: UserListItem) => void;
  /** Select mode on a list: the row picks the person instead of opening them. */
  selectMode?: boolean;
  selected?: boolean;
  onSelectToggle?: (user: UserListItem) => void;
  /** Cleaning up who you follow: the tick closes the row. */
  tickLast?: boolean;
}

/**
 * One person: avatar, name with badge, @handle and how you relate, then
 * Follow and the menu. Memoised with identity-stable handlers, so a tap
 * re-renders the row that changed and nothing else.
 */
const NetworkRow = memo(function NetworkRow({ user, isNew, isSelf, showFollowsYou, followDisabled, onUserClick, onFollowToggle, onMenu, selectMode, selected, onSelectToggle, tickLast }: NetworkRowProps) {
  const { t, i18n } = useTranslation();
  const name = nameOf(user);
  const tick = <span aria-hidden data-tick data-state={selected ? 'checked' : 'unchecked'} className="text-white" />;
  // Said in words, never by colour alone.
  const relation = !isSelf && showFollowsYou && user.followsYou ? t('follow.followsYou', 'Follows you') : null;
  return (
    <div
      role="listitem"
      data-network-row
      data-new={isNew ? 'true' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-xl px-2 py-2 transition-colors [@media(hover:hover)]:hover:bg-white/[0.05]',
        isNew && 'bg-white/[0.07]',
        selected && 'bg-white/[0.07]',
      )}
    >
      <button
        type="button"
        {...personMenu(selectMode ? undefined : user.username, selectMode ? undefined : user.address)} onClick={() => (selectMode && onSelectToggle ? onSelectToggle(user) : onUserClick(user))}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        role={selectMode ? 'checkbox' : undefined}
        aria-checked={selectMode ? !!selected : undefined}
        data-network-select={selectMode ? (selected ? 'on' : 'off') : undefined}
        aria-label={selectMode ? name : t('network.viewProfileOf', { name, defaultValue: 'View {{name}}' })}
      >
        {selectMode && !tickLast && tick}
        <Avatar className="h-10 w-10 shrink-0">
          {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
          <AvatarFallback className="bg-zinc-800 text-sm text-white">
            {(name || '?')[0].toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <BadgedName
            address={user.address}
            verified={user.isVerified}
            badgeBalance={user.badgeBalance}
            badgeLock={user.badgeLock}
            username={user.username}
            className="block truncate text-[14px] font-semibold leading-5 text-white"
          >
            {name}
          </BadgedName>
          <span className="flex min-w-0 items-center gap-1 text-[13px] leading-5 text-zinc-400">
            <span className="truncate">
              {personHandle(user)}
            </span>
            {isNew && (
              <span className="shrink-0 rounded border border-current px-1 text-[11px] font-semibold text-white">{t('follow.new', 'New')}</span>
            )}
            {relation && (
              <>
                <span aria-hidden className="shrink-0">·</span>
                <span data-network-relation className="shrink-0 whitespace-nowrap">{relation}</span>
              </>
            )}
            {user.lastPostAt !== undefined && (
              <>
                <span aria-hidden className="shrink-0">·</span>
                <span className="shrink-0 whitespace-nowrap">
                  {user.lastPostAt ? formatRelativeTime(user.lastPostAt, i18n.language) : t('feed.followingEmptyTitle', 'No posts yet')}
                </span>
              </>
            )}
          </span>
        </span>
        {selectMode && tickLast && tick}
      </button>

      {!isSelf && !selectMode && (
        <button
          type="button"
          data-network-follow={user.isFollowing ? 'following' : user.isPending ? 'pending' : 'follow'}
          // Solid key on dark, solid ink on light themes (white on white vanished).
          data-contrast-solid={user.isFollowing || user.isPending ? undefined : ''}
          onClick={(e) => { e.stopPropagation(); onFollowToggle(user); }}
          disabled={user.isPending || followDisabled}
          className={cn(
            'h-8 shrink-0 rounded-lg px-3 text-[13px] font-semibold transition-[background-color,transform] active:scale-[0.97] disabled:opacity-45',
            user.isFollowing || user.isPending
              ? 'bg-white/[0.08] text-zinc-200 [@media(hover:hover)]:hover:bg-white/[0.12]'
              : 'bg-white text-zinc-950 [@media(hover:hover)]:hover:bg-zinc-200 [html[data-system-tone=light]_&]:bg-[#111114] [html[data-system-tone=light]_&]:text-white [html[data-theme=light]_&]:bg-[#111114] [html[data-theme=light]_&]:text-white',
          )}
        >
          {user.isFollowing
            ? t('follow.following', 'Following')
            : user.isPending
              ? t('follow.requested', 'Requested')
              : user.followsYou ? t('follow.followBack', 'Follow back') : t('follow.follow', 'Follow')}
        </button>
      )}
      {!isSelf && !selectMode && (
        <button
          type="button"
          data-network-menu
          onClick={(e) => { e.stopPropagation(); onMenu(user); }}
          aria-label={t('network.moreFor', { name, defaultValue: 'More options for {{name}}' })}
          title={t('network.moreFor', { name, defaultValue: 'More options for {{name}}' })}
          className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-white"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      )}
    </div>
  );
});

interface SheetAction {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  danger?: boolean;
  onSelect: () => void;
}

const UpIcon = ({ className }: { className?: string }) => <Back className={cn(className, 'rotate-90')} />;
const DownIcon = ({ className }: { className?: string }) => <Back className={cn(className, '-rotate-90')} />;

const listActionClass = 'flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-white/10 bg-white/[0.05] px-2 text-[13px] font-semibold text-zinc-100 transition-colors [@media(hover:hover)]:hover:bg-white/[0.1] [@media(hover:hover)]:hover:text-white';

function SheetRows({ actions }: { actions: SheetAction[] }) {
  return (
    <div role="menu" className="flex flex-col">
      {actions.map(({ key, label, icon: Icon, danger, onSelect }) => (
        <button
          key={key}
          type="button"
          role="menuitem"
          data-network-action={key}
          onClick={onSelect}
          className={cn(
            'flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium transition-colors [@media(hover:hover)]:hover:bg-white/[0.06]',
            danger ? 'text-red-400' : 'text-white',
          )}
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          <span className="min-w-0 truncate">{label}</span>
        </button>
      ))}
    </div>
  );
}

type SheetState =
  | { kind: 'row'; user: UserListItem }
  | { kind: 'addToList'; user: UserListItem }
  | { kind: 'confirm'; action: 'block' | 'removeFollower'; user: UserListItem }
  | { kind: 'sort' }
  | { kind: 'bulkAddToList' }
  | { kind: 'list' | 'listLook' | 'listMerge' | 'listPeople' | 'listInvite'; group: FollowGroup }
  | { kind: 'deleteList'; group: FollowGroup };

/** Each tab scrolls in a box of its own, laid over the others: only the picked one shows. */
const paneClass = (active: boolean, inline: boolean) =>
  cn('absolute inset-0 overflow-y-auto overscroll-contain px-2 pb-6', inline && 'max-md:pb-24', !active && 'invisible');

interface PeopleRowsProps extends Pick<NetworkRowProps, 'onUserClick' | 'onFollowToggle' | 'onMenu' | 'onSelectToggle' | 'showFollowsYou'> {
  users: UserListItem[];
  loading: boolean;
  failed: boolean;
  /** Why this list is not for you to see, when that is the answer. */
  closed?: string;
  onRetry: () => void;
  empty: { search: string } | { title: string; description?: string; action?: AppStateAction };
  viewer?: string | null;
  isNew?: (user: UserListItem, index: number) => boolean;
  /** Set while people are being picked. */
  selected?: string[];
  picked?: ReadonlySet<string>;
  children?: React.ReactNode;
}

function PeopleRows({ users, loading, failed, closed, onRetry, empty, viewer, isNew, selected, picked, children, ...row }: PeopleRowsProps) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="flex flex-col">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-2 py-2">
            <Skeleton className="h-10 w-10 rounded-[20%]" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        ))}
      </div>
    );
  }
  if (closed) return <AppState icon="accounts" kind="empty" size="drawer" title={closed} />;
  if (failed) return <LoadFailed icon="accounts" size="drawer" onRetry={onRetry} />;
  if (users.length === 0) {
    return 'search' in empty
      ? <AppState icon="search" kind="search-empty" size="drawer" title={t('follow.noResults')} description={t('follow.noMatches', { query: empty.search })} />
      : <AppState icon="accounts" kind="empty" size="drawer" title={empty.title} description={empty.description} primaryAction={empty.action} />;
  }
  return (
    <div role="list" className="flex flex-col">
      {users.map((user, index) => (
        <NetworkRow
          key={user.address}
          user={user}
          isNew={!!isNew?.(user, index)}
          isSelf={!!viewer && viewer.toLowerCase() === user.address.toLowerCase()}
          followDisabled={false}
          selectMode={!!selected || !!picked}
          selected={selected ? selected.includes(user.address.toLowerCase()) : !!picked?.has(user.address.toLowerCase())}
          tickLast={!!picked}
          {...row}
        />
      ))}
      {children}
    </div>
  );
}

interface PeoplePaneProps extends Pick<NetworkRowProps, 'onUserClick' | 'onFollowToggle' | 'onMenu'> {
  active: boolean;
  /** What the tab in view shows. A pane behind it keeps its own last one. */
  view: PeopleView;
  viewer?: string | null;
  profile: string;
  isOwn: boolean;
  inline: boolean;
  /** How many rows at the top are new. */
  newCount: number;
  newUsernames?: Set<string>;
  /** Who is ticked, while this list is being cleaned up. */
  picked?: ReadonlySet<string>;
  onSelectToggle?: (user: UserListItem) => void;
}

/** One of the people tabs. While another tab is in view nothing the panel does redraws it. */
const PeoplePane = memo(function PeoplePane({ active, view: current, viewer, profile, isOwn, inline, newCount, newUsernames, picked, ...row }: PeoplePaneProps) {
  const { t } = useTranslation();
  const [view, setView] = useState(current);
  if (active && view !== current) setView(current);
  const people = useNetworkPeople(viewer, profile, view, active);
  const followOverrides = useFollowOverrides();
  const users = useMemo(() => applyOverrides(people.users, followOverrides), [people.users, followOverrides]);

  // Another sort, search or filter is another list: it starts at its top.
  const scrollRef = useRef<HTMLDivElement>(null);
  const viewKey = `${view.sort}|${view.filter ?? ''}|${view.search}`;
  useLayoutEffect(() => { scrollRef.current?.scrollTo({ top: 0 }); }, [viewKey]);

  // The second page follows the first quietly: 30 people are three screens of
  // the sheet, and the first flick would stop dead at their end.
  const sentinelRef = useNextPageAhead({
    hasNextPage: active && people.hasMore, isFetchingNextPage: people.isLoadingMore, fetchNextPage: people.loadMore, near: 1400, shown: users.length,
  });

  const empty = (): PeopleRowsProps['empty'] => {
    if (view.search) return { search: view.search };
    if (view.filter) {
      return { title: t('network.noFiltered', 'No one here'), description: view.filter === 'inactive' ? t('network.noInactive', 'Everyone you follow has posted in the last 60 days.') : view.tab === 'following' ? t('network.noNotFollowingBack', 'Everyone you follow follows you back.') : t('network.noNotFollowedBack', 'You follow back everyone who follows you.') };
    }
    if (view.tab === 'friends') return { title: t('network.noFriends', 'No friends yet') };
    return view.tab === 'followers'
      ? { title: t('follow.noFollowersYet') }
      : { title: t('follow.notFollowingAnyone'), description: t('follow.followToSeeThem') };
  };

  const closed = () => {
    const reason = people.error ? getErrorMessage(people.error).toLowerCase() : '';
    if (reason.includes('hidden')) return t('follow.errHidden');
    return reason.includes('authentication required') ? t('follow.errPrivate') : undefined;
  };

  return (
    <div ref={scrollRef} data-network-pane={active ? 'on' : 'off'} aria-hidden={!active || undefined} className={paneClass(active, inline)}>
      <PeopleRows
        users={users}
        loading={people.isLoading}
        failed={people.failed}
        closed={closed()}
        onRetry={() => void people.retry()}
        empty={empty()}
        viewer={viewer}
        isNew={(user, index) => view.tab === 'followers' && (
          index < newCount || !!newUsernames?.has((user.username || '').replace('@', '').toLowerCase())
        )}
        showFollowsYou={(view.tab === 'following' && view.filter !== 'inactive') || !isOwn}
        picked={picked}
        {...row}
      >
        {people.isLoadingMore && <PageRowsLoading rows={2} round className="px-4 py-3" />}
        {people.hasMore && <div ref={sentinelRef} className="h-1" />}
      </PeopleRows>
    </div>
  );
}, (before, after) => !before.active && !after.active);

function applyOverrides(list: UserListItem[], overrides: ReadonlyMap<string, boolean>): UserListItem[] {
  return list.map(u => {
    const override = overrides.get(u.address.toLowerCase());
    return override === undefined || override === u.isFollowing ? u : { ...u, isFollowing: override };
  });
}

export function FollowersListDrawer({
  inline = false,
  open,
  onOpenChange,
  profileAddress,
  listType,
  newCount = 0,
  newUsernames,
}: FollowersListDrawerProps) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { walletAddress: currentUserAddress, isAuthenticated } = useAuth();
  const { handleApiError } = useReauthHandler();
  const followOverrides = useFollowOverrides();
  const queryClient = useQueryClient();

  const isOwn = !!currentUserAddress && profileAddress.toLowerCase() === currentUserAddress.toLowerCase();
  const [tab, setTab] = useState<NetworkTab>(listType);
  const [filter, setFilter] = useState<NetworkFilter>('all');
  // Tabs opened since the panel came up stay drawn behind the one in view, so
  // going back to one shows it exactly as it was left.
  const [visited, setVisited] = useState<DisplayTab[]>([]);
  // Opening again (or from another button) starts on the tab it was opened for.
  const openedAs = open ? `${listType}:${isOwn}` : '';
  const [openedFor, setOpenedFor] = useState('');
  if (openedAs !== openedFor) {
    setOpenedFor(openedAs);
    if (open) {
      setTab(listType === 'lists' && !isOwn ? 'following' : listType);
      setFilter('all');
      setVisited([]);
    }
  }
  const pane: DisplayTab = inline && tab === 'following' && filter === 'notBack' ? 'notBack' : tab;
  if (open && openedAs === openedFor && !visited.includes(pane)) setVisited([...visited, pane]);

  const officialFollowers = tab === 'followers' && profileAddress?.toLowerCase() === OFFICIAL_ACCOUNT_ADDRESS;
  const [savedSort, setSavedSort] = useState<NetworkSort | null>(() => readSavedSort());
  const sort: NetworkSort = savedSort ?? (officialFollowers ? 'oldest' : 'recent');
  const pickSort = useCallback((next: NetworkSort) => {
    setSavedSort(next);
    try { localStorage.setItem(SORT_STORAGE_KEY, next); } catch { /* private mode */ }
  }, []);
  const [searchQuery, setSearchQuery] = useSurfaceDraft('components/app/profile/FollowersListDrawer.tsx:searchQuery', '');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [reportUser, setReportUser] = useState<string | null>(null);
  const { groups, createGroup, renameGroup, deleteGroup, duplicateGroup, mergeGroups, setLook, toggleMember, addMembers, removeMembers, toggleFavorite, moveGroup } = useFollowGroups();
  const looks = useListLooks();
  const invites = useListInvites(open && isOwn && tab === 'lists').data;
  /** A link to a list that is gone would let people join nothing. */
  const closeInvites = (ids: string[]) => invites?.links.filter(l => ids.includes(l.listId)).forEach(l => { closeListInvite(l.listId).catch(() => undefined); });
  // Select and act (on a list): pick people, then message, share, add or remove them together.
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [broadcast, setBroadcast] = useState<{ kind: 'message' | 'share'; recipients: string[] } | null>(null);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const activeList = groups.find(g => g.id === activeListId) || null;
  useEffect(() => { setSelectMode(false); setSelected([]); setBroadcast(null); }, [activeListId, tab]);
  const onSelectToggleStable = useCallback((user: UserListItem) => {
    const lower = user.address.toLowerCase();
    setSelected(prev => (prev.includes(lower) ? prev.filter(a => a !== lower) : [...prev, lower]));
  }, []);
  // A new device has no lists until the account's own copy arrives.
  const prefs = useUserPreferences();
  const listsPending = groups.length === 0 && !!prefs && !prefs.hydrated;
  const [newListName, setNewListName] = useSurfaceDraft('components/app/profile/FollowersListDrawer.tsx:newGroupName', '');
  const [renameDraft, setRenameDraft] = useState('');

  // Follow back all (own Followers).
  const canFollowBackAll = tab === 'followers' && isOwn;
  const [showFollowBackAll, setShowFollowBackAll] = useState(false);
  const [isFollowingBackAll, setIsFollowingBackAll] = useState(false);
  const [bulkFollowProgress, setBulkFollowProgress] = useState({ completed: 0, total: 0 });
  const [isFindingFollowBacks, setIsFindingFollowBacks] = useState(false);
  const followBackSheetOpenRef = useRef(false);
  const [followBackSheet, setFollowBackSheet] = useState<{
    stage: FollowBackAllStage;
    candidates: UserListItem[];
    followed: number;
    failed: number;
  } | null>(null);
  const [followBackNudge, setFollowBackNudge] = useState(false);
  const followBackAnnouncedRef = useRef(false);
  const followBackStreakRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const counts = useNetworkCounts(currentUserAddress, profileAddress, open);
  const countsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshCountsSoon = useCallback(() => {
    if (countsTimer.current) clearTimeout(countsTimer.current);
    countsTimer.current = setTimeout(() => refreshNetwork(queryClient, currentUserAddress), 900);
  }, [queryClient, currentUserAddress]);

  const apiFilter = filter === 'inactive' && isOwn && tab === 'following' ? 'inactive' : filter === 'notBack' && isOwn
    ? (tab === 'following' ? 'notFollowingBack' : tab === 'followers' ? 'notFollowedBack' : undefined)
    : undefined;

  const view = useMemo<PeopleView>(() => ({
    tab: tab === 'lists' ? 'following' : tab,
    sort,
    search: tab === 'lists' ? '' : debouncedSearch,
    filter: apiFilter,
  }), [tab, sort, debouncedSearch, apiFilter]);
  const people = useNetworkPeople(currentUserAddress, profileAddress, view, open && tab !== 'lists');
  const { users, hasMore } = people;
  // A server that counts inactive people can also unfollow many at once.
  const canCleanUp = isOwn && typeof counts?.inactive === 'number';
  const cleaning = canCleanUp && open && tab === 'following' && !!apiFilter;
  const cleanUp = useFollowingCleanUp(currentUserAddress, profileAddress, view, cleaning);

  // Once the first tab is in, the others are read behind it.
  const firstTabIn = open && (tab === 'lists' || !people.isLoading);
  useEffect(() => {
    if (!firstTabIn || !profileAddress) return;
    const sortFor = (of: PeopleTab): NetworkSort =>
      savedSort ?? (of === 'followers' && profileAddress.toLowerCase() === OFFICIAL_ACCOUNT_ADDRESS ? 'oldest' : 'recent');
    const views: PeopleView[] = (['friends', 'following', 'followers'] as const).map(of => ({ tab: of, sort: sortFor(of), search: '' }));
    if (inline && isOwn) views.push({ tab: 'following', sort: sortFor('following'), search: '', filter: 'notFollowingBack' });
    warmNetworkPeople(queryClient, currentUserAddress, profileAddress, views);
  }, [firstTabIn, profileAddress, savedSort, inline, isOwn, queryClient, currentUserAddress]);

  const listMembers = useListMembers(currentUserAddress, activeList, open && tab === 'lists');
  useEffect(() => {
    if (!open || tab !== 'lists' || !isOwn || !currentUserAddress) return;
    warmListMembers(queryClient, currentUserAddress, groups.filter(g => g.members.length > 0).slice(0, WARM_LISTS));
  }, [open, tab, isOwn, groups, queryClient, currentUserAddress]);

  // Closing resets everything but the remembered sort.
  useEffect(() => {
    if (open) return;
    setSearchQuery.initialize('');
    setDebouncedSearch('');
    setSheet(null);
    setActiveListId(null);
    followBackStreakRef.current = 0;
    setShowFollowBackAll(false);
    setIsFollowingBackAll(false);
    setIsFindingFollowBacks(false);
    followBackSheetOpenRef.current = false;
    setFollowBackSheet(null);
    setFollowBackNudge(false);
    followBackAnnouncedRef.current = false;
    setBulkFollowProgress({ completed: 0, total: 0 });
  }, [open, setSearchQuery]);

  const patchUser = useCallback((address: string, patch: Partial<UserListItem>) => {
    patchPerson(queryClient, currentUserAddress, address, patch);
  }, [queryClient, currentUserAddress]);

  const handleUserClick = (user: UserListItem) => {
    onOpenChange(false);
    navigate(user.username ? profilePath(user.username) : `/profile?id=${user.address}`);
  };

  const recordFollowBack = useCallback(() => {
    followBackStreakRef.current += 1;
    if (followBackStreakRef.current >= FOLLOW_BACK_ALL_REVEAL_THRESHOLD) setShowFollowBackAll(true);
  }, []);

  const handleFollowToggle = (user: UserListItem) => {
    if (!isAuthenticated) {
      askSignIn();
      return;
    }
    const name = nameOf(user);

    if (!user.isFollowing && user.isPrivate) {
      patchUser(user.address, { isPending: true });
      if (canFollowBackAll && user.followsYou) recordFollowBack();
      else followBackStreakRef.current = 0;
      followUser(user.address)
        .then(() => { toast.success(t('follow.requestSentTo', { name })); })
        .catch((err: unknown) => {
          followBackStreakRef.current = 0;
          const msg = getErrorMessage(err).toLowerCase();
          if (msg.includes('already pending')) {
            toast.info(t('follow.requestAlreadyPending'));
          } else if (msg.includes('already') || msg.includes('following')) {
            patchUser(user.address, { isPending: false, isFollowing: true });
            toast.info(t('follow.alreadyFollowing', { name }));
          } else {
            patchUser(user.address, { isPending: false });
            void import('@/lib/error-feedback').then(({ announceIfRateLimited }) => {
              if (!announceIfRateLimited(err)) handleApiError(err, t('follow.updateFailed'));
            });
          }
        });
      return;
    }

    const wasFollowing = user.isFollowing === true;
    const isFollowBack = canFollowBackAll && user.followsYou && !wasFollowing;
    if (!isFollowBack) followBackStreakRef.current = 0;
    else recordFollowBack();
    patchUser(user.address, { isFollowing: !wasFollowing });
    void toggleFollowFor(queryClient, user.address, wasFollowing, {
      name,
      onError: (err, info) => {
        if (isFollowBack) followBackStreakRef.current = 0;
        patchUser(user.address, { isFollowing: wasFollowing });
        if (!info.handled) handleApiError(err, t('follow.updateFailed'));
      },
    }).then((ok) => { if (ok) refreshCountsSoon(); });
  };

  const handleUserClickRef = useRef(handleUserClick);
  handleUserClickRef.current = handleUserClick;
  const handleFollowToggleRef = useRef(handleFollowToggle);
  handleFollowToggleRef.current = handleFollowToggle;
  const onUserClickStable = useCallback((user: UserListItem) => handleUserClickRef.current(user), []);
  const onFollowToggleStable = useCallback((user: UserListItem) => handleFollowToggleRef.current(user), []);
  const onMenuStable = useCallback((user: UserListItem) => setSheet({ kind: 'row', user }), []);

  const isCurrentUser = useCallback((address: string) =>
    currentUserAddress?.toLowerCase() === address.toLowerCase(), [currentUserAddress]);

  const withOverrides = useCallback((list: UserListItem[]) => applyOverrides(list, followOverrides), [followOverrides]);

  const shownListMembers = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    const matching = q
      ? listMembers.users.filter(u => `${u.displayName || ''} ${u.username || ''} ${u.address}`.toLowerCase().includes(q))
      : listMembers.users;
    return withOverrides(sortLocally(matching, sort));
  }, [listMembers.users, debouncedSearch, sort, withOverrides]);
  const displayUsers = useMemo(() => withOverrides(users), [users, withOverrides]);

  const newUsernameSet = useMemo(
    () => new Set((newUsernames || []).map(name => name.replace('@', '').toLowerCase())),
    [newUsernames],
  );
  const marksNew = canFollowBackAll && (newCount > 0 || newUsernameSet.size > 0);
  const topRowsAreNew = marksNew && sort === 'recent' && !debouncedSearch && filter === 'all';

  // ---- Row actions -----------------------------------------------------

  const runAction = useCallback(async (work: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>) => {
    try {
      await work();
      toast.success(done, undo ? {
        action: {
          label: t('common.undo', 'Undo'),
          onClick: () => { void undo().catch(() => toast.error(t('network.actionFailed', "That didn't work. Try again."))); },
        },
      } : undefined);
      return true;
    } catch (err) {
      handleApiError(err, t('network.actionFailed', "That didn't work. Try again."));
      return false;
    }
  }, [handleApiError, t]);

  const favorites = groups.find(g => g.id === FAVORITES_GROUP_ID);
  const listName = useCallback((group: FollowGroup) =>
    group.id === FAVORITES_GROUP_ID ? t('network.favorites', 'Favorites') : group.name, [t]);

  const duplicateList = (group: FollowGroup) => {
    const copied = (name: string) => t('network.copyName', { name });
    // The word for "copy" stays readable on a list with a long name.
    const room = MAX_GROUP_NAME - copied('').length;
    duplicateGroup(group.id, copied(listName(group).slice(0, room)));
  };

  const rowActions = (user: UserListItem): SheetAction[] => {
    const name = nameOf(user);
    const lower = user.address.toLowerCase();
    const close = () => setSheet(null);
    const actions: SheetAction[] = [
      { key: 'profile', label: t('network.viewProfile', 'View profile'), icon: ProfileIcon, onSelect: () => { close(); handleUserClick(user); } },
      {
        key: 'message', label: t('network.message', 'Send message'), icon: MessagesIcon, onSelect: () => {
          close();
          onOpenChange(false);
          openDmDock({ address: user.address, username: user.username?.replace('@', ''), displayName: user.displayName, avatarUrl: user.avatarUrl });
        },
      },
    ];
    if (isOwn && user.isFollowing) {
      const isFav = !!favorites?.members.includes(lower);
      actions.push(
        { key: 'addToList', label: t('network.addToList', 'Add to list'), icon: SaveIcon, onSelect: () => setSheet({ kind: 'addToList', user }) },
        {
          key: 'favorite', label: isFav ? t('network.unfavorite', 'Remove from favorites') : t('network.favorite', 'Add to favorites'), icon: LikeIcon,
          onSelect: () => {
            close();
            const result = toggleFavorite(user.address);
            if (result === null) toast.error(t('follow.groupLimitReached', 'Group limit reached'));
            else toast.success(result ? t('network.favorited', { name, defaultValue: '{{name}} added to favorites' }) : t('network.unfavorited', { name, defaultValue: '{{name}} removed from favorites' }));
          },
        },
      );
    }
    if (isOwn && tab === 'lists' && activeList && activeList.members.includes(lower)) {
      const group = activeList;
      actions.push({
        key: 'removeFromList', label: t('network.removeFromList', { list: listName(group), defaultValue: 'Remove from {{list}}' }), icon: MinusIcon,
        onSelect: () => {
          close();
          toggleMember(group.id, user.address);
          toast.success(t('network.removedFromList', { name, list: listName(group), defaultValue: '{{name}} removed from {{list}}' }), {
            action: { label: t('common.undo', 'Undo'), onClick: () => toggleMember(group.id, user.address) },
          });
        },
      });
    }
    if (isAuthenticated) {
      actions.push({
        key: 'mute', label: t('hidePerson.menu', 'Hide or mute'), icon: MuteIcon, onSelect: () => {
          close();
          openHidePerson({ address: user.address, name });
        },
      });
    }
    if (isAuthenticated && user.isFollowing) {
      actions.push({
        key: 'unfollow', label: t('network.unfollow', 'Unfollow'), icon: UnfollowIcon, onSelect: () => {
          close();
          handleFollowToggle(user);
          toast(t('network.unfollowed', { name, defaultValue: 'Unfollowed {{name}}' }), {
            action: { label: t('common.undo', 'Undo'), onClick: () => handleFollowToggle({ ...user, isFollowing: false }) },
          });
        },
      });
    }
    if (isOwn && user.followsYou && (tab === 'followers' || tab === 'friends')) {
      actions.push({ key: 'removeFollower', label: t('network.removeFollower', 'Remove follower'), icon: UnfollowIcon, onSelect: () => setSheet({ kind: 'confirm', action: 'removeFollower', user }) });
    }
    if (isAuthenticated) {
      actions.push(
        { key: 'block', label: t('network.block', 'Block'), icon: BlockedIcon, danger: true, onSelect: () => setSheet({ kind: 'confirm', action: 'block', user }) },
        { key: 'report', label: t('network.report', 'Report'), icon: ReportIcon, danger: true, onSelect: () => { close(); setReportUser(user.address); } },
      );
    }
    return actions;
  };

  const confirmSheetAction = async (action: 'block' | 'removeFollower', user: UserListItem) => {
    setSheet(null);
    const name = nameOf(user);
    if (action === 'block') {
      const ok = await runAction(() => blockUser(user.address), t('network.blocked', { name, defaultValue: 'Blocked {{name}}' }));
      if (ok) {
        dropPerson(queryClient, currentUserAddress, profileAddress, user.address, ['friends', 'following', 'followers']);
        dropFromLists(queryClient, currentUserAddress, user.address);
        refreshCountsSoon();
      }
      return;
    }
    const ok = await runAction(() => removeFollower(user.address), t('network.removedFollower', { name, defaultValue: '{{name}} no longer follows you' }));
    if (ok) {
      dropPerson(queryClient, currentUserAddress, profileAddress, user.address, ['followers', 'friends']);
      patchUser(user.address, { followsYou: false });
      refreshCountsSoon();
    }
  };

  // ---- Follow back all (unchanged behaviour) ---------------------------

  const getEveryFollowListItem = useCallback(async (type: 'followers' | 'following') => {
    const items: UserListItem[] = [];
    let pageNo = 1;
    let next = true;
    while (next) {
      const response = await getFollowList(currentUserAddress!, type, { page: pageNo, limit: 100, sortBy: 'createdAt', sortOrder: 'desc' });
      items.push(...response.items.map(mapFollowListItem));
      next = response.items.length > 0 && (response.pagination?.hasMore ?? false);
      pageNo += 1;
    }
    return items;
  }, [currentUserAddress]);

  const findFollowBackCandidates = useCallback(async () => {
    const { items } = await getFollowList(currentUserAddress!, 'followers', { page: 1, limit: 100, filter: 'notFollowedBack' })
      .catch(() => ({ items: null as FollowListItem[] | null }));
    // Servers without the filter answer the plain list; walk both then.
    let candidates: UserListItem[];
    if (items && items.every(i => i.isFollowing !== true)) {
      const all: UserListItem[] = [];
      let pageNo = 1;
      let more = true;
      while (more) {
        const res = await getFollowList(currentUserAddress!, 'followers', { page: pageNo, limit: 100, filter: 'notFollowedBack' });
        all.push(...res.items.map(mapFollowListItem));
        more = res.items.length > 0 && (res.pagination?.hasMore ?? false);
        pageNo += 1;
      }
      candidates = all;
    } else {
      const [allFollowers, allFollowing] = await Promise.all([getEveryFollowListItem('followers'), getEveryFollowListItem('following')]);
      const followingAddresses = new Set(allFollowing.map(u => u.address.toLowerCase()));
      candidates = allFollowers.filter(u => !followingAddresses.has(u.address.toLowerCase()));
    }
    followOverrides.forEach((following, address) => {
      if (following) candidates = candidates.filter(u => u.address.toLowerCase() !== address);
    });
    const pending = new Set(users.filter(u => u.isPending).map(u => u.address.toLowerCase()));
    return Array.from(new Map(
      candidates
        .filter(u => !isCurrentUser(u.address) && !pending.has(u.address.toLowerCase()))
        .map(u => [u.address.toLowerCase(), u]),
    ).values());
  }, [currentUserAddress, followOverrides, getEveryFollowListItem, isCurrentUser, users]);

  const runFollowBackAll = useCallback(async (candidates: UserListItem[]) => {
    if (isFollowingBackAll) return null;
    setIsFollowingBackAll(true);
    setBulkFollowProgress({ completed: 0, total: candidates.length });
    try {
      let nextIndex = 0;
      let completed = 0;
      let failed = 0;
      let batchSupported = true;
      while (batchSupported && nextIndex < candidates.length) {
        const chunk = candidates.slice(nextIndex, nextIndex + BULK_FOLLOW_BATCH_SIZE);
        let results: FollowBatchResult[];
        try {
          results = await followUsersBatch(chunk.map(u => u.address));
        } catch (err) {
          if (completed === 0) { batchSupported = false; break; }
          throw err;
        }
        const byAddress = new Map(results.map(r => [r.address.toLowerCase(), r]));
        for (const u of chunk) {
          const result = byAddress.get(u.address.toLowerCase());
          if (!result?.ok) failed += 1;
          else if (result.status === 'pending') patchUser(u.address, { isPending: true });
          else markFollowedFor(queryClient, u.address);
          completed += 1;
        }
        nextIndex += chunk.length;
        setBulkFollowProgress({ completed, total: candidates.length });
      }
      const worker = async () => {
        while (nextIndex < candidates.length) {
          const u = candidates[nextIndex++];
          if (u.isPrivate) {
            try {
              await followUser(u.address);
              patchUser(u.address, { isPending: true });
            } catch (err) {
              if (getErrorMessage(err).toLowerCase().includes('already pending')) patchUser(u.address, { isPending: true });
              else failed += 1;
            }
          } else {
            const ok = await toggleFollowFor(queryClient, u.address, false, { silent: true, onError: () => {} });
            if (!ok) failed += 1;
          }
          completed += 1;
          setBulkFollowProgress({ completed, total: candidates.length });
        }
      };
      await Promise.all(Array.from({ length: Math.min(BULK_FOLLOW_CONCURRENCY, candidates.length) }, () => worker()));
      refreshCountsSoon();
      return { followed: candidates.length - failed, failed };
    } catch (err) {
      handleApiError(err, t('follow.followBackAllFailed', 'Could not follow everyone back'));
      return null;
    } finally {
      setIsFollowingBackAll(false);
    }
  }, [handleApiError, isFollowingBackAll, patchUser, queryClient, refreshCountsSoon, t]);

  const toastFollowBackResult = useCallback((result: { followed: number; failed: number }) => {
    const { followed, failed } = result;
    if (failed === 0) toast.success(t('follow.followedBackCount', { count: followed, defaultValue: 'Followed back {{count}} people' }), { id: 'follow-back-all' });
    else if (followed > 0) toast.warning(t('follow.followedBackSome', { defaultValue: 'Followed back {{followed}} people; {{failed}} failed', followed, failed }), { id: 'follow-back-all' });
    else toast.error(t('follow.followBackAllFailed', 'Could not follow anyone back'), { id: 'follow-back-all' });
  }, [t]);

  const confirmFollowBack = useCallback(async (candidates: UserListItem[]) => {
    if (isFollowingBackAll) return;
    followBackSheetOpenRef.current = true;
    setFollowBackSheet({ stage: 'working', candidates, followed: 0, failed: 0 });
    const result = await runFollowBackAll(candidates);
    const ok = !!result && result.followed > 0;
    if (!followBackSheetOpenRef.current) {
      if (result) toastFollowBackResult(result);
      else toast.error(t('follow.followBackAllFailed', 'Could not follow anyone back'), { id: 'follow-back-all' });
      return;
    }
    setFollowBackSheet(ok ? { stage: 'done', candidates, ...result! } : { stage: 'failed', candidates, followed: 0, failed: candidates.length });
  }, [isFollowingBackAll, runFollowBackAll, t, toastFollowBackResult]);

  const handleFollowBackAll = useCallback(async () => {
    if (!canFollowBackAll || !currentUserAddress || isFollowingBackAll || isFindingFollowBacks) return;
    setIsFindingFollowBacks(true);
    let candidates: UserListItem[];
    try {
      candidates = await findFollowBackCandidates();
    } catch (err) {
      handleApiError(err, t('follow.followBackAllFailed', 'Could not follow everyone back'));
      return;
    } finally {
      setIsFindingFollowBacks(false);
    }
    if (candidates.length === 0) {
      toast.info(t('follow.everyoneFollowedBack', 'You already follow back everyone'));
      return;
    }
    followBackSheetOpenRef.current = true;
    setFollowBackSheet({ stage: 'confirm', candidates, followed: 0, failed: 0 });
  }, [canFollowBackAll, currentUserAddress, findFollowBackCandidates, handleApiError, isFindingFollowBacks, isFollowingBackAll, t]);

  const closeFollowBackSheet = useCallback(() => {
    followBackSheetOpenRef.current = false;
    setFollowBackSheet(null);
  }, []);

  const hasVisibleFollowBacks = displayUsers.some(u => !isCurrentUser(u.address) && u.followsYou && !u.isFollowing && !u.isPending);
  const followBackButtonVisible = canFollowBackAll && (apiFilter === 'notFollowedBack' || showFollowBackAll) && (hasVisibleFollowBacks || hasMore || isFollowingBackAll || isFindingFollowBacks);
  useEffect(() => {
    if (!followBackButtonVisible || followBackAnnouncedRef.current) return;
    followBackAnnouncedRef.current = true;
    setFollowBackNudge(true);
    playFollowBackChime();
  }, [followBackButtonVisible]);

  // ---- Render ----------------------------------------------------------

  const tabCount = (key: DisplayTab): number | null => {
    if (key === 'lists') return listsPending ? null : groups.length;
    if (key === 'notBack') {
      // Friends are mutual follows, so the difference covers every page.
      return typeof counts?.following === 'number' && typeof counts.friends === 'number'
        ? Math.max(0, counts.following - counts.friends)
        : null;
    }
    const value = counts?.[key];
    return typeof value === 'number' ? value : null;
  };
  const tabs: DisplayTab[] = inline && isOwn
    ? ['friends', 'following', 'followers', 'notBack', 'lists']
    : isOwn ? ['friends', 'following', 'followers', 'lists'] : ['friends', 'following', 'followers'];
  const tabLabel: Record<DisplayTab, string> = {
    notBack: t('network.notFollowingBack', 'Not following you back'),
    friends: t('network.friends', 'Friends'),
    following: t('follow.following', 'Following'),
    followers: t('follow.followers', 'Followers'),
    lists: t('network.lists', 'Lists'),
  };
  const tabItems = tabs.map(key => {
    const n = tabCount(key);
    return {
      key,
      // Count over the name, like a profile's counters. The count line is
      // there before the numbers arrive, so nothing moves when they land.
      label: (
        <span className="flex flex-col items-center leading-none">
          <span data-network-tab-count className="text-[15px] font-semibold tabular-nums text-white">
            {n !== null ? formatCount(n) : '\u00a0'}
          </span>
          <span className="mt-1 text-[12px] font-medium">{tabLabel[key]}</span>
        </span>
      ),
    };
  });

  const filterLabel = tab === 'following'
    ? t('network.notFollowingBack', 'Not following you back')
    : t('network.notFollowedBack', "You don't follow back");
  const inListView = tab === 'lists' && !!activeList;
  // Nothing to look through or sort in an empty list.
  const emptyTab = !searchQuery && filter === 'all' && (inListView ? activeList?.members.length === 0 : tabCount(tab) === 0);
  const showFilters = !emptyTab && isOwn && ((tab === 'following' && (!inline || (canCleanUp && filter !== 'notBack'))) || tab === 'followers');
  const filterTabs: { id: NetworkFilter; label: string; count?: number }[] = [
    { id: 'all', label: t('network.filterAll', 'All') },
    ...(tab === 'following' && canCleanUp ? [{ id: 'inactive' as const, label: t('network.inactive', 'Inactive'), count: counts?.inactive || undefined }] : []),
    ...(tab === 'following' && inline ? [] : [{ id: 'notBack' as const, label: filterLabel, count: tab === 'following' && canCleanUp ? tabCount('notBack') || undefined : undefined }]),
  ];
  const showSearch = !emptyTab && (tab !== 'lists' || inListView);
  const resultCount = inListView ? shownListMembers.length : people.totalCount;

  const createList = () => {
    const created = createGroup(newListName);
    if (created) setNewListName.complete(newListName, '');
    else if (groups.length >= MAX_GROUPS) toast.error(t('follow.groupLimitReached', 'Group limit reached'));
  };

  const renderSheet = () => {
    if (!sheet) return null;
    const close = () => setSheet(null);
    if (sheet.kind === 'bulkAddToList') {
      const others = groups.filter(g => g.id !== activeListId);
      return (
        <PanelSheet key="sheet" data-network-sheet="" title={t('network.addSelectedToList', { count: selected.length, defaultValue: 'Add {{count}} to a list' })} onClose={close}>
          <div role="menu" className="flex flex-col">
            {others.length === 0 && <p className="px-3 py-3 text-[13px] text-zinc-400">{t('network.noOtherLists', 'No other lists yet. Make one on the Lists tab.')}</p>}
            {others.map(group => (
              <button
                key={group.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  addMembers(group.id, selected);
                  close();
                  toast.success(t('network.addedToList', { count: selected.length, list: listName(group), defaultValue: '{{count}} added to {{list}}' }));
                }}
                className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-white [@media(hover:hover)]:hover:bg-white/[0.06]"
              >
                <span className="min-w-0 flex-1 truncate">{listName(group)}</span>
                <span className="shrink-0 text-[12px] tabular-nums text-zinc-400">{formatCount(group.members.length)}</span>
              </button>
            ))}
          </div>
        </PanelSheet>
      );
    }
    if (sheet.kind === 'row') {
      return (
        <PanelSheet key="sheet" data-network-sheet="" title={nameOf(sheet.user)} onClose={close}>
          <SheetRows actions={rowActions(sheet.user)} />
        </PanelSheet>
      );
    }
    if (sheet.kind === 'addToList') {
      const user = sheet.user;
      const lower = user.address.toLowerCase();
      return (
        <PanelSheet key="sheet" data-network-sheet="" title={t('network.addToList', 'Add to list')} onClose={close}>
          <div role="group" className="flex flex-col">
            {groups.map(group => {
              const member = group.members.includes(lower);
              return (
                <button
                  key={group.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={member}
                  onClick={() => (group.id === FAVORITES_GROUP_ID ? toggleFavorite(user.address) : toggleMember(group.id, user.address))}
                  className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-white [@media(hover:hover)]:hover:bg-white/[0.06]"
                >
                  <span aria-hidden data-tick data-state={member ? 'checked' : 'unchecked'} />
                  <span className="min-w-0 flex-1 truncate">{listName(group)}</span>
                  <span className="shrink-0 text-[12px] tabular-nums text-zinc-400">{formatCount(group.members.length)}</span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-2 px-1 pb-2 pt-2">
            <input
              type="text"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const created = createGroup(newListName, user.address);
                if (created) setNewListName.complete(newListName, '');
              }}
              maxLength={MAX_GROUP_NAME}
              placeholder={groups.length >= MAX_GROUPS ? t('follow.groupLimitReached') : t('network.newListName', 'New list name')}
              disabled={groups.length >= MAX_GROUPS}
              aria-label={t('network.newListName', 'New list name')}
              className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 disabled:opacity-45 md:text-sm"
            />
            <Button
              size="sm"
              disabled={!newListName.trim() || groups.length >= MAX_GROUPS}
              onClick={() => { const created = createGroup(newListName, user.address); if (created) setNewListName.complete(newListName, ''); }}
              className="h-10 shrink-0 px-4"
            >
              {t('network.createList', 'Create')}
            </Button>
          </div>
        </PanelSheet>
      );
    }
    if (sheet.kind === 'confirm') {
      const { user, action } = sheet;
      const name = nameOf(user);
      const block = action === 'block';
      return (
        <PanelSheet key="sheet" data-network-sheet="" title={block ? t('network.blockTitle', { name, defaultValue: 'Block {{name}}?' }) : t('network.removeFollowerTitle', { name, defaultValue: 'Remove {{name}} as a follower?' })} onClose={close}>
          <p className="px-3 pb-3 text-[14px] leading-5 text-zinc-400">
            {block
              ? t('network.blockBody', "They won't be able to message you or see your posts. You can unblock them in Settings.")
              : t('network.removeFollowerBody', "They won't be told. They can follow you again later.")}
          </p>
          <div className="flex flex-col gap-1.5 px-1 pb-2">
            <Button
              data-network-confirm={action}
              onClick={() => void confirmSheetAction(action, user)}
              className={cn('h-[42px] w-full rounded-[10px] text-[14px] font-semibold', 'bg-red-500/15 text-red-400 [@media(hover:hover)]:hover:bg-red-500/25')}
            >
              {block ? t('network.block', 'Block') : t('network.removeFollower', 'Remove follower')}
            </Button>
            <Button variant="ghost" onClick={close} className="h-[42px] w-full text-[14px]">
              {t('common.cancel', 'Cancel')}
            </Button>
          </div>
        </PanelSheet>
      );
    }
    if (sheet.kind === 'sort') {
      return (
        <PanelSheet key="sheet" data-network-sheet="" title={t('network.sort', 'Sort')} onClose={close}>
          <div role="radiogroup" className="flex flex-col">
            {SORTS.map(option => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={sort === option}
                data-network-sort={option}
                onClick={() => { pickSort(option); close(); }}
                className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-white [@media(hover:hover)]:hover:bg-white/[0.06]"
              >
                <span>{t(...SORT_LABELS[option])}</span>
                {sort === option && <Check className="h-4 w-4 shrink-0" />}
              </button>
            ))}
          </div>
        </PanelSheet>
      );
    }
    if (sheet.kind === 'list') {
      const group = sheet.group;
      const index = groups.findIndex(g => g.id === group.id);
      return (
        <PanelSheet key="sheet" data-network-sheet="" title={listName(group)} onClose={close}>
          {group.id !== FAVORITES_GROUP_ID && (
            <div className="flex gap-2 px-1 pb-2">
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && renameDraft.trim()) { renameGroup(group.id, renameDraft); close(); } }}
                maxLength={MAX_GROUP_NAME}
                aria-label={t('network.rename', 'Rename')}
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
              />
              <Button size="sm" disabled={!renameDraft.trim()} onClick={() => { renameGroup(group.id, renameDraft); close(); }} className="h-10 shrink-0 px-4">
                {t('network.rename', 'Rename')}
              </Button>
            </div>
          )}
          <SheetRows actions={[
            { key: 'people', label: t('network.editPeople'), icon: PeopleIcon, onSelect: () => setSheet({ kind: 'listPeople', group }) },
            { key: 'invite', label: t('network.invite.menu'), icon: LinkIcon, onSelect: () => setSheet({ kind: 'listInvite', group }) },
            { key: 'look', label: t('network.listLook'), icon: LookIcon, onSelect: () => setSheet({ kind: 'listLook', group }) },
            ...(groups.length < MAX_GROUPS ? [{ key: 'duplicate', label: t('network.duplicateList'), icon: CopyIcon, onSelect: () => { duplicateList(group); close(); } }] : []),
            ...(groups.length > 1 ? [{ key: 'merge', label: t('network.mergeLists'), icon: MergeIcon, onSelect: () => setSheet({ kind: 'listMerge', group }) }] : []),
            ...(index > 0 ? [{ key: 'up', label: t('network.moveUp', 'Move up'), icon: UpIcon, onSelect: () => moveGroup(group.id, -1) }] : []),
            ...(index < groups.length - 1 ? [{ key: 'down', label: t('network.moveDown', 'Move down'), icon: DownIcon, onSelect: () => moveGroup(group.id, 1) }] : []),
            { key: 'delete', label: t('network.deleteList', 'Delete list'), icon: DeleteIcon, danger: true, onSelect: () => setSheet({ kind: 'deleteList', group }) },
          ]} />
        </PanelSheet>
      );
    }
    // The list as it is now, not as it was when its menu opened.
    const group = groups.find(g => g.id === sheet.group.id) ?? sheet.group;
    if (sheet.kind === 'listLook') {
      return <ListLookSheet key="sheet" group={group} name={listName(group)} look={looks[group.id]} onChange={(patch) => setLook(group.id, patch)} onClose={close} />;
    }
    if (sheet.kind === 'listInvite') {
      return <ListInviteSheet key="sheet" group={group} name={listName(group)} me={currentUserAddress || ''} look={looks[group.id]} onClose={close} />;
    }
    if (sheet.kind === 'listMerge') {
      return (
        <MergeListsSheet
          key="sheet"
          group={group}
          groups={groups}
          nameOf={listName}
          onMerge={(others, removeOthers) => {
            const undo = mergeGroups(group.id, others, removeOthers);
            if (removeOthers) closeInvites(others);
            close();
            toast.success(t('network.mergedInto', { count: others.length, list: listName(group) }), { action: { label: t('common.undo', 'Undo'), onClick: undo } });
          }}
          onClose={close}
        />
      );
    }
    if (sheet.kind === 'listPeople') {
      return (
        <ListPeopleSheet
          key="sheet"
          group={group}
          name={t('network.peopleOn', { name: listName(group) })}
          me={currentUserAddress || ''}
          onSave={(add, remove) => {
            if (add.length) addMembers(group.id, add);
            if (remove.length) removeMembers(group.id, remove);
            close();
          }}
          onClose={close}
        />
      );
    }
    return (
      <PanelSheet key="sheet" data-network-sheet="" title={t('network.deleteListTitle', { name: listName(group), defaultValue: 'Delete {{name}}?' })} onClose={close}>
        <p className="px-3 pb-3 text-[14px] leading-5 text-zinc-400">{t('network.deleteListBody', 'You keep following everyone in it. Only the list goes.')}</p>
        <div className="flex flex-col gap-1.5 px-1 pb-2">
          <Button
            onClick={() => { deleteGroup(group.id); closeInvites([group.id]); if (activeListId === group.id) setActiveListId(null); close(); }}
            className="h-[42px] w-full bg-red-500/15 text-[14px] text-red-400 [@media(hover:hover)]:hover:bg-red-500/25"
          >
            {t('network.deleteList', 'Delete list')}
          </Button>
          <Button variant="ghost" onClick={close} className="h-[42px] w-full text-[14px]">{t('common.cancel', 'Cancel')}</Button>
        </div>
      </PanelSheet>
    );
  };

  const renderLists = () => (
    <div data-network-lists className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          type="text"
          value={newListName}
          onChange={(e) => setNewListName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') createList(); }}
          maxLength={MAX_GROUP_NAME}
          placeholder={groups.length >= MAX_GROUPS ? t('follow.groupLimitReached') : t('network.newListName', 'New list name')}
          disabled={groups.length >= MAX_GROUPS}
          aria-label={t('network.newListName', 'New list name')}
          className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 disabled:opacity-45 md:text-sm"
        />
        <Button size="sm" disabled={!newListName.trim() || groups.length >= MAX_GROUPS} onClick={createList} className="h-10 shrink-0 px-4">
          {t('network.createList', 'Create')}
        </Button>
      </div>
      <p className="text-[12px] leading-4 text-zinc-400">{t('network.listsHint', 'Only you can see your lists. Each one is also a filter on your Following feed.')}</p>
      <WaitingBroadcasts />
      {listsPending ? (
        <PageRowsLoading rows={3} />
      ) : groups.length === 0 ? (
        <AppState icon="accounts" kind="empty" size="drawer" title={t('network.noLists', 'No lists yet')} description={t('network.noListsDesc', 'Make a list like Close friends or Artists, then add people from the menu next to their name.')} />
      ) : (
        <div role="list" className="flex flex-col">
          {groups.map(group => (
            <div key={group.id} role="listitem" data-network-list={group.id} className="-mx-2 flex items-center gap-2 rounded-xl px-2 [@media(hover:hover)]:hover:bg-white/[0.05]">
              <button
                type="button"
                onClick={() => { setActiveListId(group.id); setSearchQuery.initialize(''); setDebouncedSearch(''); }}
                className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 text-left"
              >
                <ListTile id={group.id} look={looks[group.id]} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold leading-5 text-white">{listName(group)}</span>
                  <span className="block text-[13px] leading-5 text-zinc-400">
                    {t('network.peopleCount', { count: group.members.length, n: formatCount(group.members.length), defaultValue: '{{n}} people' })}
                  </span>
                </span>
                <Next className="h-4 w-4 shrink-0 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => { setRenameDraft(group.id === FAVORITES_GROUP_ID ? '' : group.name); setSheet({ kind: 'list', group }); }}
                aria-label={t('network.listOptions', { name: listName(group), defaultValue: 'Options for {{name}}' })}
                title={t('network.listOptions', { name: listName(group), defaultValue: 'Options for {{name}}' })}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-white"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const { theme } = useAppTheme();
  const scrollerNetwork = theme === 'scroller' && inline;
  const immersiveNetwork = (useImmersivePage() && inline) || scrollerNetwork;
  const selectTab = (key: DisplayTab) => {
    setTab(key === 'notBack' ? 'following' : key);
    setFilter(key === 'notBack' ? 'notBack' : 'all');
    setActiveListId(null);
  };
  const content = (
    <>
        <div className="px-2 pb-2" data-scroller-tabs={scrollerNetwork || undefined}>
          {immersiveNetwork ? <PageTabs<DisplayTab>
            tabs={tabs.map(id => ({ id, label: tabLabel[id], count: tabCount(id) ?? undefined }))}
            value={tab === 'following' && filter === 'notBack' ? 'notBack' : tab}
            onChange={selectTab}
          /> : <GlassFilterRow<DisplayTab>
            items={tabItems}
            activeKey={pane}
            onSelect={selectTab}
            borderRadius="0.625rem"
            buttonClassName="min-w-max flex-1 px-2 py-2"
          />}
        </div>

        {inListView && activeList && (
          <div data-list-hub className="px-4 pb-2">
            {looks[activeList.id]?.cover && <img src={storageImage(looks[activeList.id].cover, 960)} alt="" className="mb-2 h-24 w-full rounded-2xl object-cover md:h-32" />}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setActiveListId(null); setSearchQuery.initialize(''); setDebouncedSearch(''); }}
                aria-label={t('network.allLists', 'All lists')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-300 [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white"
              >
                <Back className="h-4 w-4" />
              </button>
              {!looks[activeList.id]?.cover && looks[activeList.id] && <ListTile id={activeList.id} look={looks[activeList.id]} />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold leading-5 text-white">{listName(activeList)}</p>
                <p className="truncate text-[12px] leading-4 text-zinc-400">
                  {t('network.peopleCount', { count: activeList.members.length, n: formatCount(activeList.members.length), defaultValue: '{{n}} people' })}
                  {' · '}{t('network.privateList', 'Private list')}
                </p>
              </div>
              <button
                type="button"
                data-list-action="people"
                onClick={() => setSheet({ kind: 'listPeople', group: activeList })}
                aria-label={t('network.editPeople')}
                title={t('network.editPeople')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-300 [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white"
              >
                <PeopleIcon className="h-[18px] w-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => { setRenameDraft(activeList.id === FAVORITES_GROUP_ID ? '' : activeList.name); setSheet({ kind: 'list', group: activeList }); }}
                aria-label={t('network.listOptions', { name: listName(activeList), defaultValue: 'Options for {{name}}' })}
                title={t('network.listOptions', { name: listName(activeList), defaultValue: 'Options for {{name}}' })}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-white"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            </div>
            {isOwn && activeList.members.length > 0 && (
              <div role="toolbar" aria-label={listName(activeList)} className="mt-2 flex gap-2">
                <button
                  type="button"
                  data-list-action="message"
                  onClick={() => setBroadcast({ kind: 'message', recipients: activeList.members })}
                  className={listActionClass}
                >
                  <MessagesIcon className="h-4 w-4 shrink-0 max-[380px]:hidden" />
                  <span className="truncate">{t('network.sendToEach')}</span>
                </button>
                <button
                  type="button"
                  data-list-action="post"
                  onClick={() => navigate(`/app/upload?list=${encodeURIComponent(activeList.id)}`)}
                  className={listActionClass}
                >
                  <PostIcon className="h-4 w-4 shrink-0 max-[380px]:hidden" />
                  <span className="truncate">{t('network.postToList')}</span>
                </button>
                <button
                  type="button"
                  data-list-action="select"
                  aria-pressed={selectMode}
                  aria-label={selectMode ? t('common.cancel', 'Cancel') : t('network.listSelect', 'Select')}
                  onClick={() => { setSelectMode(v => !v); setSelected([]); }}
                  className={cn(listActionClass, 'w-11 flex-none px-0', selectMode && 'bg-white/[0.14] text-white')}
                >
                  {selectMode ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                </button>
              </div>
            )}
          </div>
        )}

        {showSearch && (
          <div className="flex gap-2 px-4 pb-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={immersiveNetwork && !inListView ? t('common.search', 'Search') : inListView ? t('network.searchList', 'Search this list') : t('network.searchPlaceholder', 'Search people')}
                aria-label={inListView ? t('network.searchList', 'Search this list') : t('network.searchPlaceholder', 'Search people')}
                className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.05] pl-9 pr-8 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label={t('common.clear', 'Clear')}
                  onClick={() => setSearchQuery.complete(searchQuery, '')}
                  className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 [@media(hover:hover)]:hover:text-white"
                >
                  <X data-item-x className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <Button
              size="sm"
              variant="ghost"
              data-network-sort-button
              onClick={() => setSheet({ kind: 'sort' })}
              aria-label={`${t('network.sort', 'Sort')}: ${t(...SORT_LABELS[sort])}`}
              title={`${t('network.sort', 'Sort')}: ${t(...SORT_LABELS[sort])}`}
              className="h-10 shrink-0 gap-1.5 border border-white/10 bg-white/[0.05] px-3 text-[13px] text-zinc-200 [@media(hover:hover)]:hover:bg-white/[0.1] [@media(hover:hover)]:hover:text-white"
            >
              <SortIcon className="h-4 w-4" />
              <span className="hidden max-w-[9rem] truncate sm:inline">{t(...SORT_LABELS[sort])}</span>
            </Button>
          </div>
        )}

        {showFilters && (
          <div className="flex min-h-[36px] items-center gap-2 px-4 pb-2">
            <PageTabs<NetworkFilter>
              size="sm"
              className="min-w-0 flex-1"
              tabs={filterTabs}
              value={filter}
              onChange={setFilter}
            />
            {/* The picked tab already carries the full count. */}
            {(debouncedSearch || (filter !== 'all' && !cleaning)) && resultCount !== null && !people.isLoading && (
              <span data-network-result-count aria-live="polite" className="ml-auto shrink-0 text-[12px] tabular-nums text-zinc-400">
                {t('network.peopleCount', { count: resultCount, n: formatCount(resultCount), defaultValue: '{{n}} people' })}
              </span>
            )}
          </div>
        )}

        {followBackButtonVisible && (
          <div className="px-4 pb-2">
            <FollowBackAllButton
              onClick={handleFollowBackAll}
              finding={isFindingFollowBacks}
              working={isFollowingBackAll}
              completed={bulkFollowProgress.completed}
              total={bulkFollowProgress.total}
              nudge={followBackNudge}
              onNudgeEnd={() => setFollowBackNudge(false)}
            />
          </div>
        )}

        <div className="relative min-h-0 flex-1">
          {visited.filter(key => key !== 'lists').map(key => (
            <PeoplePane
              key={key}
              active={open && pane === key}
              view={view}
              viewer={currentUserAddress}
              profile={profileAddress}
              isOwn={isOwn}
              inline={inline}
              newCount={topRowsAreNew ? newCount : 0}
              newUsernames={marksNew ? newUsernameSet : undefined}
              picked={cleaning && pane === key ? cleanUp.picked : undefined}
              onSelectToggle={cleanUp.toggle}
              onUserClick={onUserClickStable}
              onFollowToggle={onFollowToggleStable}
              onMenu={onMenuStable}
            />
          ))}
          {isOwn && visited.includes('lists') && (
            <div className={paneClass(tab === 'lists' && !activeList, inline)} aria-hidden={tab !== 'lists' || !!activeList || undefined}>
              <div className="px-2">{renderLists()}</div>
            </div>
          )}
          {inListView && activeList && (
            <div key={activeList.id} className={paneClass(true, inline)}>
              <PeopleRows
                users={shownListMembers}
                loading={listMembers.isLoading || (!listMembers.users.length && !listMembers.complete && listMembers.isFetching)}
                failed={listMembers.failed}
                onRetry={() => void listMembers.retry()}
                empty={debouncedSearch
                  ? { search: debouncedSearch }
                  : { title: t('network.listEmpty', 'No one in this list yet'), description: t('network.listEmptyAdd'), action: { label: t('network.editPeople'), onClick: () => setSheet({ kind: 'listPeople', group: activeList }) } }}
                viewer={currentUserAddress}
                showFollowsYou
                onUserClick={onUserClickStable}
                onFollowToggle={onFollowToggleStable}
                onMenu={onMenuStable}
                selected={selectMode ? selected : undefined}
                onSelectToggle={onSelectToggleStable}
              />
            </div>
          )}
        </div>

        {cleaning && displayUsers.length > 0 && <CleanUpBar cleanUp={cleanUp} total={people.totalCount ?? displayUsers.length} aboveNav={inline} />}

        {inListView && activeList && selectMode && (
          <div data-list-bulk-bar className="mx-2 mb-2 flex items-center gap-1 rounded-2xl border border-white/10 bg-zinc-950/90 p-1.5 shadow-2xl backdrop-blur-2xl animate-in slide-in-from-bottom-4 fade-in duration-200">
            <button
              type="button"
              onClick={() => setSelected(selected.length === listMembers.users.length ? [] : listMembers.users.map(u => u.address.toLowerCase()))}
              className="h-10 shrink-0 rounded-xl px-3 text-[13px] font-semibold tabular-nums text-white [@media(hover:hover)]:hover:bg-white/[0.08]"
            >
              {selected.length === listMembers.users.length && selected.length > 0
                ? t('network.selectNone', 'None')
                : t('network.selectedCount', { count: selected.length, defaultValue: '{{count}} selected' })}
            </button>
            <span className="flex-1" />
            {([
              ['message', MessagesIcon, t('network.listMessage', 'Message'), () => setBroadcast({ kind: 'message', recipients: selected })],
              ['share', ShareIcon, t('network.listShare', 'Share'), () => setBroadcast({ kind: 'share', recipients: selected })],
              ['add', SaveIcon, t('network.addToList', 'Add to list'), () => setSheet({ kind: 'bulkAddToList' })],
              ['remove', MinusIcon, t('network.removeSelected', 'Remove from list'), () => {
                const group = activeList;
                const picked = [...selected];
                removeMembers(group.id, picked);
                setSelected([]);
                toast.success(t('network.removedManyFromList', { count: picked.length, list: listName(group), defaultValue: '{{count}} removed from {{list}}' }), {
                  action: { label: t('common.undo', 'Undo'), onClick: () => addMembers(group.id, picked) },
                });
              }],
            ] as const).map(([key, Icon, label, run]) => (
              <button
                key={key}
                type="button"
                data-list-bulk={key}
                disabled={selected.length === 0}
                onClick={run}
                aria-label={label}
                title={label}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-colors disabled:opacity-35 [@media(hover:hover)]:hover:bg-white/[0.08]"
              >
                <Icon className="h-[18px] w-[18px]" />
              </button>
            ))}
          </div>
        )}

        <AnimatePresence>{renderSheet()}</AnimatePresence>
        <AnimatePresence>
          {broadcast && (
            <ListBroadcastSheet
              key="broadcast"
              kind={broadcast.kind}
              recipients={broadcast.recipients}
              people={listMembers.users}
              me={currentUserAddress}
              onClose={() => setBroadcast(null)}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {followBackSheet && (
            <FollowBackAllSheet
              key="follow-back"
              stage={followBackSheet.stage}
              count={followBackSheet.candidates.length}
              completed={bulkFollowProgress.completed}
              followed={followBackSheet.followed}
              failed={followBackSheet.failed}
              onConfirm={() => void confirmFollowBack(followBackSheet.candidates)}
              onClose={closeFollowBackSheet}
            />
          )}
        </AnimatePresence>
        <ReportModal
          open={!!reportUser}
          onOpenChange={(next) => { if (!next) setReportUser(null); }}
          reportType="user"
          userId={reportUser || ''}
        />
    </>
  );

  if (inline) {
    return (
      <PanelOnPage.Provider value>
        {/* On a phone the list runs on under the bottom bar instead of being cut off above it. */}
        <div data-network-panel data-kit-flat-skip className="relative isolate flex h-[calc(100dvh-4rem)] min-h-[22rem] flex-col text-white md:h-[calc(100dvh-7rem)]">
          {content}
        </div>
      </PanelOnPage.Provider>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="h-[92dvh] max-h-[92dvh] md:h-[85dvh] md:max-h-[85dvh]" hideHandle data-network-panel>
        <DrawerHeader className="px-4 pb-2">
          <DrawerTitle className="flex items-center gap-2 text-white">
            {isOwn ? (listType === 'friends' ? t('network.friends', 'Friends') : t('network.title', 'My network')) : t('network.titleOther', 'Network')}
          </DrawerTitle>
        </DrawerHeader>
        {content}
      </DrawerContent>
    </Drawer>
  );
}
