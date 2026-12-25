import { memo, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { askSignIn } from '@/lib/ask-sign-in';
import { personMenu } from '@/lib/item-menu';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import UserPlus from '@/components/ui/cut-icons/add-account';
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
import EditIcon from '@/components/ui/cut-icons/edit';
import DeleteIcon from '@/components/ui/cut-icons/delete';
import MinusIcon from '@/components/ui/cut-icons/minus';
import Users from '@/components/ui/cut-icons/communities';
import ShareIcon from '@/components/ui/cut-icons/share';
import { ListBroadcastSheet } from '@/components/app/profile/ListBroadcastSheet';
import type { BroadcastKind } from '@/lib/list-broadcast';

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
  getNetworkCounts,
  followUser,
  followUsersBatch,
  removeFollower,
  blockUser,
  type FollowListItem,
  type FollowBatchResult,
  type NetworkCounts,
} from '@/lib/api/dehub';
import { muteUser, unmuteUser } from '@/lib/api/dehub/mutes';
import { useFollowOverrides, toggleFollowFor, markFollowedFor } from '@/hooks/use-follow';
import { buildAvatarUrl } from '@/lib/media-url';
import { useAuth } from '@/contexts/AuthContext';
import { useReauthHandler } from '@/hooks/use-reauth-handler';
import { useFollowGroups, MAX_GROUPS, MAX_GROUP_NAME, FAVORITES_GROUP_ID, type FollowGroup } from '@/hooks/use-follow-groups';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { openDmDock } from '@/hooks/use-dm-dock';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { AppState } from '@/components/app/AppState';
import { FollowBackAllButton, FollowBackAllSheet, type FollowBackAllStage } from '@/components/app/profile/FollowBackAllSheet';
import { ReportModal } from '@/components/app/modals/ReportModal';
import { playFollowBackChime } from '@/lib/follow-back-chime';
import { BadgedName } from '@/components/app/BadgedName';
import { formatCount } from '@/lib/format-count';
import type { BadgeLock } from '@/lib/staking-badges';
import { profilePath } from '@/lib/profile-path';
import { personName, personHandle } from '@/lib/person-name';

const PAGE_SIZE = 30;
const LIST_CHUNK = 100;
const FOLLOW_BACK_ALL_REVEAL_THRESHOLD = 2;
const BULK_FOLLOW_CONCURRENCY = 4;
const BULK_FOLLOW_BATCH_SIZE = 50;

export type NetworkTab = 'friends' | 'following' | 'followers' | 'lists';
type NetworkSort = 'recent' | 'oldest' | 'joined' | 'az' | 'za';
type NetworkFilter = 'all' | 'notBack';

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
const SORT_API: Record<NetworkSort, { sortBy: 'createdAt' | 'displayName' | 'joined'; sortOrder: 'asc' | 'desc' }> = {
  recent: { sortBy: 'createdAt', sortOrder: 'desc' },
  oldest: { sortBy: 'createdAt', sortOrder: 'asc' },
  joined: { sortBy: 'joined', sortOrder: 'desc' },
  az: { sortBy: 'displayName', sortOrder: 'asc' },
  za: { sortBy: 'displayName', sortOrder: 'desc' },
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
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null) {
    const value = error as { message?: unknown; error?: unknown };
    if (typeof value.message === 'string') return value.message;
    if (typeof value.error === 'string') return value.error;
  }
  return String(error);
}

interface UserListItem {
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

function mapFollowListItem(item: FollowListItem): UserListItem {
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
  };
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
}

/**
 * One person: avatar, name with badge, @handle and how you relate, then
 * Follow and the menu. Memoised with identity-stable handlers, so a tap
 * re-renders the row that changed and nothing else.
 */
const NetworkRow = memo(function NetworkRow({ user, isNew, isSelf, showFollowsYou, followDisabled, onUserClick, onFollowToggle, onMenu, selectMode, selected, onSelectToggle }: NetworkRowProps) {
  const { t } = useTranslation();
  const name = nameOf(user);
  // Said in words, never by colour alone.
  const relation = !isSelf && showFollowsYou && user.followsYou ? t('follow.followsYou', 'Follows you') : null;
  return (
    <div
      role="listitem"
      data-network-row
      data-new={isNew ? 'true' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-xl px-3 py-2 transition-colors [@media(hover:hover)]:hover:bg-white/[0.05]',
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
        {selectMode && (
          <span aria-hidden className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors', selected ? 'border-white bg-white text-zinc-950 [html[data-system-tone=light]_&]:border-[#111114] [html[data-system-tone=light]_&]:bg-[#111114] [html[data-system-tone=light]_&]:text-white [html[data-theme=light]_&]:border-[#111114] [html[data-theme=light]_&]:bg-[#111114] [html[data-theme=light]_&]:text-white' : 'border-white/30 [html[data-system-tone=light]_&]:border-black/30 [html[data-theme=light]_&]:border-black/30')}>
            {selected && <Check className="h-3.5 w-3.5" />}
          </span>
        )}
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
          </span>
        </span>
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

/**
 * The small sheet that slides up inside the panel for row actions, the sort
 * pick and list edits. Inside the panel rather than a second drawer, which
 * would fight the open one for focus and drag.
 */
const listActionClass = 'flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-white/10 bg-white/[0.05] px-2 text-[13px] font-semibold text-zinc-100 transition-colors [@media(hover:hover)]:hover:bg-white/[0.1] [@media(hover:hover)]:hover:text-white';

function PanelSheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div data-network-sheet data-vaul-no-drag className="absolute inset-0 z-50 flex flex-col justify-end md:justify-center">
      <button
        type="button"
        aria-label={t('common.close', 'Close')}
        className="absolute inset-0 bg-black/45 animate-in fade-in duration-200"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative mx-2 mb-2 flex max-h-[80%] flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-2xl animate-in slide-in-from-bottom-8 fade-in duration-300 md:mx-auto md:mb-0 md:w-full md:max-w-sm"
      >
        <div className="flex items-center justify-between gap-3 px-4 pb-1 pt-3">
          <h3 className="min-w-0 truncate text-[15px] font-semibold text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close', 'Close')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-2 pb-1">{children}</div>
      </div>
    </div>
  );
}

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
  | { kind: 'list'; group: FollowGroup }
  | { kind: 'deleteList'; group: FollowGroup };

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
  // Opening again (or from another button) starts on the tab it was opened for.
  useEffect(() => {
    if (!open) return;
    setTab(listType === 'lists' && !isOwn ? 'following' : listType);
    setFilter('all');
  }, [open, listType, isOwn]);

  const officialFollowers = tab === 'followers' && profileAddress?.toLowerCase() === OFFICIAL_ACCOUNT_ADDRESS;
  const [savedSort, setSavedSort] = useState<NetworkSort | null>(() => readSavedSort());
  const sort: NetworkSort = savedSort ?? (officialFollowers ? 'oldest' : 'recent');
  const pickSort = useCallback((next: NetworkSort) => {
    setSavedSort(next);
    try { localStorage.setItem(SORT_STORAGE_KEY, next); } catch { /* private mode */ }
  }, []);
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useSurfaceDraft('components/app/profile/FollowersListDrawer.tsx:searchQuery', '');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [counts, setCounts] = useState<NetworkCounts | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [reportUser, setReportUser] = useState<string | null>(null);
  const requestRef = useRef(0);
  const [reloadKey, setReloadKey] = useState(0);

  const { groups, createGroup, renameGroup, deleteGroup, toggleMember, addMembers, removeMembers, toggleFavorite, moveGroup } = useFollowGroups();
  // Select and act (on a list): pick people, then message, share, add or remove them together.
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [broadcast, setBroadcast] = useState<{ kind: BroadcastKind; recipients: string[]; audience: string } | null>(null);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const activeList = groups.find(g => g.id === activeListId) || null;
  useEffect(() => { setSelectMode(false); setSelected([]); setBroadcast(null); }, [activeListId, tab]);
  const onSelectToggleStable = useCallback((user: UserListItem) => {
    const lower = user.address.toLowerCase();
    setSelected(prev => (prev.includes(lower) ? prev.filter(a => a !== lower) : [...prev, lower]));
  }, []);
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

  const sentinelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const refreshCounts = useCallback(() => {
    if (!profileAddress) return;
    getNetworkCounts(profileAddress).then(setCounts).catch(() => setCounts(null));
  }, [profileAddress]);
  useEffect(() => { if (open) refreshCounts(); }, [open, refreshCounts]);
  const countsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshCountsSoon = useCallback(() => {
    if (countsTimer.current) clearTimeout(countsTimer.current);
    countsTimer.current = setTimeout(refreshCounts, 900);
  }, [refreshCounts]);

  const apiFilter = filter === 'notBack' && isOwn
    ? (tab === 'following' ? 'notFollowingBack' : tab === 'followers' ? 'notFollowedBack' : undefined)
    : undefined;

  /** Fill in what the server leaves implied on your own lists. */
  const stampOwn = useCallback((rows: UserListItem[], listTab: NetworkTab): UserListItem[] => {
    if (!isOwn) return rows;
    return rows.map(u => ({
      ...u,
      isFollowing: listTab === 'following' || listTab === 'friends' || listTab === 'lists' ? true : u.isFollowing,
      followsYou: listTab === 'followers' || listTab === 'friends' ? true : u.followsYou,
    }));
  }, [isOwn]);

  const fetchPage = useCallback(async (pageNo: number) => {
    const type = tab === 'friends' ? 'friends' : tab === 'followers' ? 'followers' : 'following';
    return getFollowList(profileAddress, type, {
      page: pageNo,
      limit: PAGE_SIZE,
      ...SORT_API[sort],
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
      ...(apiFilter ? { filter: apiFilter } : {}),
    });
  }, [tab, profileAddress, sort, debouncedSearch, apiFilter]);

  // First page of a list tab, whenever what it shows changes.
  useEffect(() => {
    if (!open || !profileAddress || tab === 'lists') return;
    const request = ++requestRef.current;
    setIsLoading(true);
    setError(null);
    scrollRef.current?.scrollTo({ top: 0 });
    fetchPage(1)
      .then(({ items, pagination }) => {
        if (request !== requestRef.current) return;
        setUsers(stampOwn(items.map(mapFollowListItem), tab));
        setPage(1);
        setHasMore(pagination?.hasMore ?? false);
        setTotalCount(pagination?.totalCount ?? null);
      })
      .catch((err: unknown) => {
        if (request !== requestRef.current) return;
        const msg = getErrorMessage(err).toLowerCase();
        setUsers([]);
        if (msg.includes('hidden')) setError(t('follow.errHidden'));
        else if (msg.includes('authentication required')) setError(t('follow.errPrivate'));
        else setError(t('follow.errLoad'));
      })
      .finally(() => { if (request === requestRef.current) setIsLoading(false); });
  }, [open, profileAddress, tab, fetchPage, stampOwn, t, reloadKey]);

  // A list's members: the people you follow who are in it, loaded whole so
  // search and sort cover all of them.
  const [listMembers, setListMembers] = useState<UserListItem[]>([]);
  const memberKey = activeList ? activeList.members.join(',') : '';
  useEffect(() => {
    if (!open || tab !== 'lists' || !activeList || !profileAddress) return;
    const request = ++requestRef.current;
    const members = activeList.members;
    if (!members.length) { setListMembers([]); setIsLoading(false); return; }
    setIsLoading(true);
    setError(null);
    (async () => {
      const out: UserListItem[] = [];
      for (let i = 0; i < members.length; i += LIST_CHUNK) {
        const { items } = await getFollowList(profileAddress, 'following', {
          only: members.slice(i, i + LIST_CHUNK),
          limit: LIST_CHUNK,
        });
        out.push(...items.map(mapFollowListItem));
      }
      if (request !== requestRef.current) return;
      setListMembers(stampOwn(out, 'lists'));
    })()
      .catch(() => { if (request === requestRef.current) setError(t('follow.errLoad')); })
      .finally(() => { if (request === requestRef.current) setIsLoading(false); });
    // memberKey stands in for the members array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, activeListId, memberKey, profileAddress, stampOwn, t, reloadKey]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore || tab === 'lists') return;
    const request = requestRef.current;
    setIsLoadingMore(true);
    try {
      const { items, pagination } = await fetchPage(page + 1);
      if (request !== requestRef.current) return;
      const next = stampOwn(items.map(mapFollowListItem), tab);
      setUsers(prev => {
        const seen = new Set(prev.map(u => u.address.toLowerCase()));
        return [...prev, ...next.filter(u => !seen.has(u.address.toLowerCase()))];
      });
      setPage(p => p + 1);
      setHasMore(pagination?.hasMore ?? false);
    } catch (err) {
      console.warn('Failed to load more of the network list:', err);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, hasMore, tab, fetchPage, page, stampOwn]);

  useEffect(() => {
    if (!open) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void loadMore(); }, { root: scrollRef.current, rootMargin: '300px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, loadMore, users.length]);

  // Closing resets everything but the remembered sort.
  useEffect(() => {
    if (open) return;
    requestRef.current++;
    setUsers([]);
    setListMembers([]);
    setError(null);
    setPage(1);
    setHasMore(false);
    setTotalCount(null);
    setSearchQuery.initialize('');
    setDebouncedSearch('');
    setFilter('all');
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
    const lower = address.toLowerCase();
    const apply = (list: UserListItem[]) => list.map(u => (u.address.toLowerCase() === lower ? { ...u, ...patch } : u));
    setUsers(apply);
    setListMembers(apply);
  }, []);
  const dropUser = useCallback((address: string) => {
    const lower = address.toLowerCase();
    setUsers(prev => prev.filter(u => u.address.toLowerCase() !== lower));
    setTotalCount(c => (c && c > 0 ? c - 1 : c));
  }, []);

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

  const withOverrides = useCallback((list: UserListItem[]) => list.map(u => {
    const override = followOverrides.get(u.address.toLowerCase());
    return override === undefined || override === u.isFollowing ? u : { ...u, isFollowing: override };
  }), [followOverrides]);

  const shownListMembers = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    const matching = q
      ? listMembers.filter(u => `${u.displayName || ''} ${u.username || ''} ${u.address}`.toLowerCase().includes(q))
      : listMembers;
    return withOverrides(sortLocally(matching, sort));
  }, [listMembers, debouncedSearch, sort, withOverrides]);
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
          setListMembers(prev => prev.filter(u => u.address.toLowerCase() !== lower));
          toast.success(t('network.removedFromList', { name, list: listName(group), defaultValue: '{{name}} removed from {{list}}' }), {
            action: { label: t('common.undo', 'Undo'), onClick: () => toggleMember(group.id, user.address) },
          });
        },
      });
    }
    if (isAuthenticated) {
      actions.push({
        key: 'mute', label: t('network.mute', 'Mute'), icon: MuteIcon, onSelect: () => {
          close();
          void runAction(() => muteUser(user.address), t('network.muted', { name, defaultValue: 'Muted {{name}}. Their posts are hidden from your feeds.' }), () => unmuteUser(user.address));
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
      if (ok) { dropUser(user.address); refreshCountsSoon(); }
      return;
    }
    const ok = await runAction(() => removeFollower(user.address), t('network.removedFollower', { name, defaultValue: '{{name}} no longer follows you' }));
    if (ok) {
      if (tab === 'followers' || tab === 'friends') dropUser(user.address);
      else patchUser(user.address, { followsYou: false });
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

  type DisplayTab = NetworkTab | 'notBack';
  const tabCount = (key: DisplayTab): number | null => {
    if (key === 'lists') return groups.length;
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
  const showFilters = isOwn && ((!inline && tab === 'following') || tab === 'followers');
  const inListView = tab === 'lists' && !!activeList;
  const showSearch = tab !== 'lists' || inListView;
  const shown = inListView ? shownListMembers : displayUsers;
  const resultCount = inListView ? shownListMembers.length : totalCount;

  const emptyState = () => {
    if (debouncedSearch) {
      return { icon: 'search' as const, kind: 'search-empty' as const, title: t('follow.noResults'), description: t('follow.noMatches', { query: debouncedSearch }) };
    }
    if (inListView) {
      return { icon: 'accounts' as const, kind: 'empty' as const, title: t('network.listEmpty', 'No one in this list yet'), description: t('network.listEmptyDesc', 'Open the menu next to anyone you follow and pick Add to list.') };
    }
    if (filter === 'notBack') {
      return { icon: 'accounts' as const, kind: 'empty' as const, title: t('network.noFiltered', 'No one here'), description: tab === 'following' ? t('network.noNotFollowingBack', 'Everyone you follow follows you back.') : t('network.noNotFollowedBack', 'You follow back everyone who follows you.') };
    }
    if (tab === 'friends') {
      return { icon: 'accounts' as const, kind: 'empty' as const, title: t('network.noFriends', 'No friends yet'), description: t('network.noFriendsDesc', 'When you and someone follow each other, they show up here.') };
    }
    return tab === 'followers'
      ? { icon: 'accounts' as const, kind: 'empty' as const, title: t('follow.noFollowersYet'), description: t('follow.followersAppearHere') }
      : { icon: 'accounts' as const, kind: 'empty' as const, title: t('follow.notFollowingAnyone'), description: t('follow.followToSeeThem') };
  };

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
        <PanelSheet title={t('network.addSelectedToList', { count: selected.length, defaultValue: 'Add {{count}} to a list' })} onClose={close}>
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
        <PanelSheet title={nameOf(sheet.user)} onClose={close}>
          <SheetRows actions={rowActions(sheet.user)} />
        </PanelSheet>
      );
    }
    if (sheet.kind === 'addToList') {
      const user = sheet.user;
      const lower = user.address.toLowerCase();
      return (
        <PanelSheet title={t('network.addToList', 'Add to list')} onClose={close}>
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
                  <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', member ? 'border-white bg-white text-zinc-950' : 'border-white/30')}>
                    {member && <Check className="h-3.5 w-3.5" />}
                  </span>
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
              className="h-10 min-w-0 flex-1 rounded-[10px] border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 disabled:opacity-45 md:text-sm"
            />
            <Button
              size="sm"
              disabled={!newListName.trim() || groups.length >= MAX_GROUPS}
              onClick={() => { const created = createGroup(newListName, user.address); if (created) setNewListName.complete(newListName, ''); }}
              className="h-10 shrink-0 rounded-[10px] px-4"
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
        <PanelSheet title={block ? t('network.blockTitle', { name, defaultValue: 'Block {{name}}?' }) : t('network.removeFollowerTitle', { name, defaultValue: 'Remove {{name}} as a follower?' })} onClose={close}>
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
            <Button variant="ghost" onClick={close} className="h-[42px] w-full rounded-[10px] text-[14px]">
              {t('common.cancel', 'Cancel')}
            </Button>
          </div>
        </PanelSheet>
      );
    }
    if (sheet.kind === 'sort') {
      return (
        <PanelSheet title={t('network.sort', 'Sort')} onClose={close}>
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
        <PanelSheet title={listName(group)} onClose={close}>
          {group.id !== FAVORITES_GROUP_ID && (
            <div className="flex gap-2 px-1 pb-2">
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && renameDraft.trim()) { renameGroup(group.id, renameDraft); close(); } }}
                maxLength={MAX_GROUP_NAME}
                aria-label={t('network.rename', 'Rename')}
                className="h-10 min-w-0 flex-1 rounded-[10px] border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm"
              />
              <Button size="sm" disabled={!renameDraft.trim()} onClick={() => { renameGroup(group.id, renameDraft); close(); }} className="h-10 shrink-0 rounded-[10px] px-4">
                {t('network.rename', 'Rename')}
              </Button>
            </div>
          )}
          <SheetRows actions={[
            ...(index > 0 ? [{ key: 'up', label: t('network.moveUp', 'Move up'), icon: Back, onSelect: () => moveGroup(group.id, -1) }] : []),
            ...(index < groups.length - 1 ? [{ key: 'down', label: t('network.moveDown', 'Move down'), icon: Next, onSelect: () => moveGroup(group.id, 1) }] : []),
            { key: 'delete', label: t('network.deleteList', 'Delete list'), icon: DeleteIcon, danger: true, onSelect: () => setSheet({ kind: 'deleteList', group }) },
          ]} />
        </PanelSheet>
      );
    }
    const group = sheet.group;
    return (
      <PanelSheet title={t('network.deleteListTitle', { name: listName(group), defaultValue: 'Delete {{name}}?' })} onClose={close}>
        <p className="px-3 pb-3 text-[14px] leading-5 text-zinc-400">{t('network.deleteListBody', 'You keep following everyone in it. Only the list goes.')}</p>
        <div className="flex flex-col gap-1.5 px-1 pb-2">
          <Button
            onClick={() => { deleteGroup(group.id); if (activeListId === group.id) setActiveListId(null); close(); }}
            className="h-[42px] w-full rounded-[10px] bg-red-500/15 text-[14px] font-semibold text-red-400 [@media(hover:hover)]:hover:bg-red-500/25"
          >
            {t('network.deleteList', 'Delete list')}
          </Button>
          <Button variant="ghost" onClick={close} className="h-[42px] w-full rounded-[10px] text-[14px]">{t('common.cancel', 'Cancel')}</Button>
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
          className="h-10 min-w-0 flex-1 rounded-[10px] border border-white/10 bg-white/[0.05] px-3 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 disabled:opacity-45 md:text-sm"
        />
        <Button size="sm" disabled={!newListName.trim() || groups.length >= MAX_GROUPS} onClick={createList} className="h-10 shrink-0 rounded-[10px] px-4">
          {t('network.createList', 'Create')}
        </Button>
      </div>
      <p className="px-1 text-[12px] leading-4 text-zinc-400">{t('network.listsHint', 'Only you can see your lists. Each one is also a filter on your Following feed.')}</p>
      {groups.length === 0 ? (
        <AppState icon="accounts" kind="empty" size="drawer" title={t('network.noLists', 'No lists yet')} description={t('network.noListsDesc', 'Make a list like Close friends or Artists, then add people from the menu next to their name.')} />
      ) : (
        <div role="list" className="flex flex-col">
          {groups.map(group => (
            <div key={group.id} role="listitem" data-network-list={group.id} className="flex items-center gap-2 rounded-xl px-1 [@media(hover:hover)]:hover:bg-white/[0.05]">
              <button
                type="button"
                onClick={() => { setActiveListId(group.id); setSearchQuery.initialize(''); setDebouncedSearch(''); }}
                className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 px-2 text-left"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white/[0.07] text-white">
                  {group.id === FAVORITES_GROUP_ID ? <LikeIcon className="h-[18px] w-[18px]" /> : <SaveIcon className="h-[18px] w-[18px]" />}
                </span>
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

  const renderPeople = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2">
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
    if (error) {
      return (
        <AppState
          icon="accounts"
          kind="error"
          size="drawer"
          title={t('follow.errorTitle')}
          description={error}
          primaryAction={{ label: t('follow.tryAgain'), onClick: () => setReloadKey(k => k + 1) }}
        />
      );
    }
    if (shown.length === 0) {
      const state = emptyState();
      return <AppState icon={state.icon} kind={state.kind} size="drawer" title={state.title} description={state.description} />;
    }
    return (
      <div role="list" className="flex flex-col">
        {shown.map((user, index) => {
          const isNew = tab === 'followers' && marksNew && (
            newUsernameSet.has((user.username || '').replace('@', '').toLowerCase()) ||
            (topRowsAreNew && index < newCount)
          );
          return (
            <NetworkRow
              key={user.address}
              user={user}
              isNew={isNew}
              isSelf={isCurrentUser(user.address)}
              showFollowsYou={tab === 'following' || tab === 'lists' || !isOwn}
              followDisabled={false}
              onUserClick={onUserClickStable}
              onFollowToggle={onFollowToggleStable}
              onMenu={onMenuStable}
              selectMode={selectMode}
              selected={selectMode && selected.includes(user.address.toLowerCase())}
              onSelectToggle={onSelectToggleStable}
            />
          );
        })}
        {isLoadingMore && (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
          </div>
        )}
        {!inListView && hasMore && <div ref={sentinelRef} className="h-1" />}
      </div>
    );
  };

  const scrollerNetwork = useAppTheme().theme === 'scroller' && inline;
  const immersiveNetwork = (useImmersivePage() || scrollerNetwork) && inline;
  const selectTab = (key: DisplayTab) => {
    setTab(key === 'notBack' ? 'following' : key);
    setFilter(key === 'notBack' ? 'notBack' : 'all');
    setActiveListId(null);
  };
  const content = (
    <>
        <div className="px-3 pb-2" data-scroller-tabs={scrollerNetwork || undefined}>
          {immersiveNetwork ? <PageTabs<DisplayTab>
            tabs={tabs.map(id => ({ id, label: tabLabel[id], count: tabCount(id) ?? undefined }))}
            value={tab === 'following' && filter === 'notBack' ? 'notBack' : tab}
            onChange={selectTab}
          /> : <GlassFilterRow<DisplayTab>
            items={tabItems}
            activeKey={inline && tab === 'following' && filter === 'notBack' ? 'notBack' : tab}
            onSelect={selectTab}
            borderRadius="0.625rem"
            buttonClassName="min-w-max flex-1 px-2 py-2"
          />}
        </div>

        {inListView && activeList && (
          <div data-list-hub className="px-3 pb-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setActiveListId(null); setSearchQuery.initialize(''); setDebouncedSearch(''); }}
                aria-label={t('network.allLists', 'All lists')}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-300 [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white"
              >
                <Back className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold leading-5 text-white">{listName(activeList)}</p>
                <p className="truncate text-[12px] leading-4 text-zinc-400">
                  {t('network.peopleCount', { count: activeList.members.length, n: formatCount(activeList.members.length), defaultValue: '{{n}} people' })}
                  {' · '}{t('network.privateList', 'Private list')}
                </p>
              </div>
            </div>
            {isOwn && activeList.members.length > 0 && (
              <div role="toolbar" aria-label={listName(activeList)} className="mt-2 flex gap-2">
                <button
                  type="button"
                  data-list-action="message"
                  onClick={() => setBroadcast({ kind: 'message', recipients: activeList.members, audience: listName(activeList) })}
                  className={listActionClass}
                >
                  <MessagesIcon className="h-4 w-4" />
                  {t('network.listMessage', 'Message')}
                </button>
                <button
                  type="button"
                  data-list-action="share"
                  onClick={() => setBroadcast({ kind: 'share', recipients: activeList.members, audience: listName(activeList) })}
                  className={listActionClass}
                >
                  <ShareIcon className="h-4 w-4" />
                  {t('network.listShare', 'Share')}
                </button>
                <button
                  type="button"
                  data-list-action="select"
                  aria-pressed={selectMode}
                  onClick={() => { setSelectMode(v => !v); setSelected([]); }}
                  className={cn(listActionClass, selectMode && 'bg-white/[0.14] text-white')}
                >
                  <Check className="h-4 w-4" />
                  {selectMode ? t('common.cancel', 'Cancel') : t('network.listSelect', 'Select')}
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
                placeholder={immersiveNetwork && !inListView ? t('common.search', 'Search') : inListView ? t('network.searchList', 'Search this list') : t('network.searchPlaceholder', 'Search name, @username or bio')}
                aria-label={inListView ? t('network.searchList', 'Search this list') : t('network.searchPlaceholder', 'Search name, @username or bio')}
                className="h-10 w-full rounded-[10px] border border-white/10 bg-white/[0.05] pl-9 pr-8 text-[16px] text-white placeholder:text-zinc-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 md:text-sm [&::-webkit-search-cancel-button]:hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label={t('common.clear', 'Clear')}
                  onClick={() => setSearchQuery.complete(searchQuery, '')}
                  className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 [@media(hover:hover)]:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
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
              className="h-10 shrink-0 gap-1.5 rounded-[10px] border border-white/10 bg-white/[0.05] px-3 text-[13px] text-zinc-200 [@media(hover:hover)]:hover:bg-white/[0.1] [@media(hover:hover)]:hover:text-white"
            >
              <SortIcon className="h-4 w-4" />
              <span className="hidden max-w-[9rem] truncate sm:inline">{t(...SORT_LABELS[sort])}</span>
            </Button>
          </div>
        )}

        {(showFilters || (showSearch && resultCount !== null)) && (
          <div className="flex min-h-[36px] items-center gap-2 px-4 pb-2">
            {showFilters && (
              <PageTabs<NetworkFilter>
                size="sm"
                className="min-w-0 flex-1"
                tabs={[
                  { id: 'all', label: t('network.filterAll', 'All') },
                  { id: 'notBack', label: filterLabel },
                ]}
                value={filter}
                onChange={setFilter}
              />
            )}
            {showSearch && resultCount !== null && !isLoading && (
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

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-6" style={{ WebkitOverflowScrolling: 'touch' }}>
          {tab === 'lists' && !activeList ? <div className="px-2">{renderLists()}</div> : renderPeople()}
        </div>

        {inListView && activeList && selectMode && (
          <div data-list-bulk-bar className="mx-2 mb-2 flex items-center gap-1 rounded-2xl border border-white/10 bg-zinc-950/90 p-1.5 shadow-2xl backdrop-blur-2xl animate-in slide-in-from-bottom-4 fade-in duration-200">
            <button
              type="button"
              onClick={() => setSelected(selected.length === listMembers.length ? [] : listMembers.map(u => u.address.toLowerCase()))}
              className="h-10 shrink-0 rounded-xl px-3 text-[13px] font-semibold tabular-nums text-white [@media(hover:hover)]:hover:bg-white/[0.08]"
            >
              {selected.length === listMembers.length && selected.length > 0
                ? t('network.selectNone', 'None')
                : t('network.selectedCount', { count: selected.length, defaultValue: '{{count}} selected' })}
            </button>
            <span className="flex-1" />
            {([
              ['message', MessagesIcon, t('network.listMessage', 'Message'), () => setBroadcast({ kind: 'message', recipients: selected, audience: t('network.selectedPeople', { count: selected.length, defaultValue: '{{count}} people' }) })],
              ['share', ShareIcon, t('network.listShare', 'Share'), () => setBroadcast({ kind: 'share', recipients: selected, audience: t('network.selectedPeople', { count: selected.length, defaultValue: '{{count}} people' }) })],
              ['add', SaveIcon, t('network.addToList', 'Add to list'), () => setSheet({ kind: 'bulkAddToList' })],
              ['remove', MinusIcon, t('network.removeSelected', 'Remove from list'), () => {
                const group = activeList;
                const picked = [...selected];
                removeMembers(group.id, picked);
                setListMembers(prev => prev.filter(u => !picked.includes(u.address.toLowerCase())));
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

        {renderSheet()}
        {broadcast && (
          <ListBroadcastSheet
            kind={broadcast.kind}
            audience={broadcast.audience}
            recipients={broadcast.recipients}
            me={currentUserAddress}
            onClose={() => setBroadcast(null)}
          />
        )}
        {followBackSheet && (
          <FollowBackAllSheet
            stage={followBackSheet.stage}
            count={followBackSheet.candidates.length}
            completed={bulkFollowProgress.completed}
            followed={followBackSheet.followed}
            failed={followBackSheet.failed}
            onConfirm={() => void confirmFollowBack(followBackSheet.candidates)}
            onClose={closeFollowBackSheet}
          />
        )}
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
      <div data-network-panel className="relative isolate flex h-[calc(100dvh-10rem)] min-h-[22rem] flex-col text-white md:h-[calc(100dvh-7rem)]">
        {content}
      </div>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass className="h-[92dvh] max-h-[92dvh] md:h-[85dvh] md:max-h-[85dvh]" hideHandle data-network-panel>
        <DrawerHeader className="px-4 pb-2">
          <DrawerTitle className="flex items-center gap-2 text-white">
            <Users className="h-5 w-5" />
            {isOwn ? (listType === 'friends' ? t('network.friends', 'Friends') : t('network.title', 'My Network')) : t('network.titleOther', 'Network')}
          </DrawerTitle>
        </DrawerHeader>
        {content}
      </DrawerContent>
    </Drawer>
  );
}
