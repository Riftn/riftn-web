import React, { Suspense, lazy, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { postingCommunity } from '@/lib/posting-community';
import { useOpenCreatePage } from '@/features/post/page/useOpenCreatePage';
import { flushSync } from 'react-dom';
import { isPhoneWelcome } from '@/hooks/use-welcome-focus';
import { PenSquare, LogIn, CornerDownLeft, Eye, EyeOff } from "lucide-react";
import LogOut from "@/components/ui/cut-icons/sign-out";

import Search from "@/components/ui/cut-icons/search";
import X from "@/components/ui/cut-icons/close";

import { DhbCoin } from '@/components/app/DhbAmount';
import { useTranslation } from 'react-i18next';
import { LiquidGlassBubble } from '@/components/ui/liquid-glass-bubble';
import { NAV_ITEMS } from '@/constants/app.constants';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { AfterPaint } from './AfterPaint';
import { MobileHeader } from './navigation/MobileHeader';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useSidebarCollapse } from '@/contexts/SidebarCollapseContext';
import { DesktopSidebar, ImmersiveNavigation } from '@/lib/sidebar-code';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { useAppTheme } from '@/contexts/ThemeContext';
import { favoritesGroup, groupMenuItems } from './navigation/menu-groups';
import { useMenuFavorites } from '@/lib/menu-favorites';
import { useMenuGroupMoves } from '@/lib/menu-group-moves';
import { MENU_GROUP_ORDER_PREF_KEY, applyMenuGroupOrder, useMenuGroupOrder, writeMenuGroupOrder } from '@/lib/menu-group-order';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useMenuLayout } from '@/lib/menu-layout';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { buildAvatarUrl } from '@/lib/media-url';
import { useSelfBadge } from '@/hooks/use-self-badge-balance';
import { useAppTokens, useAppTokensConfig } from '@/hooks/use-app-tokens';
import { HIDDEN_BALANCE, setBalanceHidden, useBalanceHidden } from '@/lib/balance-privacy';
import { BadgedName } from '@/components/app/BadgedName';
import { useUnreadNotificationCount } from '@/hooks/use-notifications';
import { useCustomUnreadCount } from '@/hooks/use-custom-notifications';
import { useDmUnreadCount as useTotalUnreadCount } from '@/lib/dm-unread-store';
import { usePublicChatMenuCount } from '@/hooks/use-public-chat-unread';
import { usePublicChatOnBar } from '@/lib/public-chat-on-bar';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { filterNavItems, exploreSearchHref } from './navigation/nav-search';
import { isOnLiveFeed } from '@/lib/home-path';
import { menuPath } from '@/lib/menu-path';
import { formatLocalCompactCount as compactCount } from '@/lib/format-count';
import { useSearchHistory } from '@/hooks/use-search-history';
// Lazy: PostModal drags in usePostForm → minting/wallet contract code. A
// static import here would pull the wallet stack into the entry bundle
// (AppSidebar is eager via AppLayout) — scripts/check-entry-bundle.mjs
// fails the build if that happens.
// Lazy for the same reason: @/lib/profiles reaches the wallet vault, and a
// static import from this eager component would put the wallet stack in the
// entry bundle.
const MenuAccountSwitcher = lazyWithRetry(() =>
  import('./navigation/MenuAccountSwitcher').then(m => ({ default: m.MenuAccountSwitcher }))
);
const FollowersListDrawer = React.lazy(() =>
  import('./profile/FollowersListDrawer').then((m) => ({ default: m.FollowersListDrawer })),
);
const ScrollerRail = lazy(() => import('./navigation/ScrollerMenu').then(m => ({ default: m.ScrollerRail })));
const PostModal = React.lazy(() =>
  import('@/features/post/PostModal').then(m => ({ default: m.PostModal }))
);
import { useAuth } from '@/contexts/AuthContext';
import { useAccountSignOut } from './AccountSignOut';
import { canManageAgents } from '@/lib/agent-access';
import { countWord } from '@/lib/count-word';

// Loaded on first empty search: it pulls in the Requests board's submit code.
// The phone menu's tiles and tab row: only drawn once the menu opens, so they
// load then (and on idle before that), off the first paint. Once their code is
// here they are drawn with the menu: a plain lazy() shows an empty sheet first
// and comes back for its tiles a second later on a busy phone.
const loadMenuLayout = () => import('./navigation/MobileMenuLayout');
const MobileMenuLayout = lazyWithRetry(() => loadMenuLayout().then((m) => ({ default: React.memo(m.MobileMenuLayout) })));
const MenuTabs = lazyWithRetry(() => loadMenuLayout().then((m) => ({ default: m.MenuTabs })));
const warmMenu = () => {
  for (const part of [MobileMenuLayout, MenuTabs, MenuAccountSwitcher]) part.preload().catch(() => {});
};
const SearchRequestPrompt = lazy(() => import('./navigation/SearchRequestPrompt').then((m) => ({ default: m.SearchRequestPrompt })));

interface AppSidebarProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

// Key by the exact history entry so a new visit to the same URL stays closed.
// Keep this outside the layout because pages such as Guide unmount the sidebar.
const menuReturns = new Map<string, { account: string | undefined; tab: string | undefined; query: string; top: number }>();

export function AppSidebar(props: AppSidebarProps) {
  const independent = !!useImmersiveDesktop();
  return independent ? <ImmersiveSidebar /> : <DefaultSidebar {...props} />;
}

function usePostComposer() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [postLiveMode, setPostLiveMode] = useState<'video' | undefined>();
  const [community, setCommunity] = useState<string | undefined>();
  // From the Live feed, the post button opens the composer on Livestream.
  const openPostModal = useCallback(() => {
    if (/^\/(?:app\/)?(?:work|bounty)(?:\/|$)/.test(location.pathname)) {
      navigate('/work/post');
      return;
    }
    setPostLiveMode(isOnLiveFeed(location.pathname) ? 'video' : undefined);
    setCommunity(postingCommunity());
    setIsPostModalOpen(true);
  }, [location.pathname, navigate]);
  // Mount on first open, keep mounted afterwards (close animation).
  const [postModalMounted, setPostModalMounted] = useState(false);
  useEffect(() => {
    if (isPostModalOpen) setPostModalMounted(true);
  }, [isPostModalOpen]);
  return { openPostModal, isPostModalOpen, setIsPostModalOpen, postLiveMode, community, postModalMounted };
}

function ImmersiveSidebar() {
  const { requestSignOut, signOutDialog } = useAccountSignOut();
  const { data: unreadCount } = useUnreadNotificationCount();
  const { data: customUnread } = useCustomUnreadCount();
  const notificationCount = (unreadCount?.total ?? 0) + (customUnread ?? 0);
  const dmUnread = useTotalUnreadCount();
  const publicChatUnread = usePublicChatMenuCount();
  // Creating a post is a page here (features/post/page), opened from AppLayout.
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const openCreatePage = useOpenCreatePage();
  const create = () => {
    if (/^\/(?:app\/)?(?:work|bounty)(?:\/|$)/.test(pathname)) navigate('/work/post');
    else openCreatePage(isOnLiveFeed(pathname) ? 'live' : undefined);
  };
  return <>
    <ImmersiveNavigation onCreate={create} onSignOut={requestSignOut}
      unread={notificationCount} messages={dmUnread + publicChatUnread} />
    {signOutDialog}
  </>;
}

function DefaultSidebar({ isOpen, onOpenChange }: AppSidebarProps) {
  const closeMenu = useCallback(() => onOpenChange(false), [onOpenChange]);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, walletAddress } = useAuth();
  const liveLegacyBalance = useSelfBadge().balance;
  const legacyBalance = liveLegacyBalance ?? user?.legacyDhbBalance ?? 0;
  const { data: appTokensConfig } = useAppTokensConfig(isOpen);
  const { data: appTokens } = useAppTokens(isOpen && appTokensConfig?.enabled === true);
  const walletBalance = appTokensConfig?.enabled ? Number(appTokens?.balance) : appTokensConfig ? legacyBalance : NaN;
  const balanceHidden = useBalanceHidden();
  const { data: unreadCount } = useUnreadNotificationCount();
  const { data: customUnread } = useCustomUnreadCount();
  const notificationCount = (unreadCount?.total ?? 0) + (customUnread ?? 0);
  // Same rule as the bottom bar's envelope: once Public Chat has its own icon
  // on the bar, Messages counts direct messages only.
  const isDesktop = useIsDesktopViewport();
  const { isCollapsed } = useSidebarCollapse();
  const { theme } = useAppTheme();
  const dmUnread = useTotalUnreadCount();
  const publicChatUnread = usePublicChatMenuCount();
  const publicChatOnBar = usePublicChatOnBar();
  const messagesUnread = dmUnread + (publicChatOnBar && !isDesktop ? 0 : publicChatUnread);

  const { t } = useTranslation();
  const [menuQuery, setMenuQuery] = useState('');
  const { addToHistory } = useSearchHistory();
  // `isKidsMode` is in the deps because `filterNavItems` reads the lock
  // directly rather than taking it as an argument — without it here the sheet
  // keeps its adult destinations until the query or the language changes.
  const isKidsMode = useKidsModeLock();
  // Every page the menu may show, before any search: what the groups sort.
  const allNavItems = useMemo(
    () => filterNavItems(NAV_ITEMS, '', t, canManageAgents(walletAddress)),
    [t, isKidsMode, walletAddress],
  );
  const visibleNavItems = useMemo(
    () => menuQuery ? filterNavItems(NAV_ITEMS, menuQuery, t, canManageAgents(walletAddress)) : allNavItems,
    [menuQuery, t, isKidsMode, walletAddress, allNavItems],
  );
  const menuGroupMoves = useMenuGroupMoves();
  const menuGroupOrder = useMenuGroupOrder();
  const menuFavorites = useMenuFavorites();
  const menuGroups = useMemo(() => {
    // In the order the tabs were dragged into (lib/menu-group-order).
    const groups = applyMenuGroupOrder(groupMenuItems(allNavItems, menuGroupMoves), menuGroupOrder);
    // Kids Mode keeps its short flat list; everyone else gets Favorites first.
    return isKidsMode || groups.length === 0 ? groups : [favoritesGroup(allNavItems, menuFavorites), ...groups];
  }, [allNavItems, menuGroupMoves, menuGroupOrder, menuFavorites, isKidsMode]);
  // Opens on Favorites once it has something in it, otherwise on Main.
  const firstMenuTab = menuGroups[0]?.id === 'favorites' && menuGroups[0].items.length === 0 ? 1 : 0;
  const menuLayout = useMenuLayout();
  const [selectedTab, setMenuTab] = useState<number | null>(null);
  const menuTab = selectedTab ?? firstMenuTab;
  // A tab dragged along the bar: save the order and stay on the same group.
  const prefs = useUserPreferences();
  const reorderMenuTabs = useCallback((ids: string[]) => {
    const activeId = menuGroups[menuTab]?.id;
    const saved = writeMenuGroupOrder(ids);
    prefs?.setPref(MENU_GROUP_ORDER_PREF_KEY, [...saved]);
    const at = applyMenuGroupOrder(menuGroups, saved).findIndex((group) => group.id === activeId);
    if (at >= 0) setMenuTab(at);
  }, [menuGroups, menuTab, prefs]);
  // Tabs layout: search is a button on the tab row until tapped, then that
  // row turns into the search field (X turns it back).
  const tabsHeader = menuLayout === 'tabs' && !isKidsMode && menuGroups.length > 1;
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  // Immersive keeps the field open above the tabs, like the Scroller menu.
  const searchOnTop = useAppTheme().theme === 'immersive';
  const showSearchField = searchOnTop || !tabsHeader || searchOpen || !!menuQuery;
  const menuTabs = tabsHeader && (
    <Suspense fallback={<div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5" />}>
      <MenuTabs groups={menuGroups} activeTab={menuTab} onTabChange={setMenuTab} onReorder={reorderMenuTabs} />
    </Suspense>
  );
  const closeSearch = useCallback(() => {
    searchInputRef.current?.blur();
    setMenuQuery('');
    setSearchOpen(false);
  }, []);
  // Only the drawer uses these tiles. Desktop has its own navigation.
  useEffect(() => {
    // The drawer can load on open. Idle callbacks often fire before the
    // initial phone welcome has finished painting.
    if (isDesktop || isPhoneWelcome()) return;
    const idle = (window as any).requestIdleCallback as ((cb: () => void) => number) | undefined;
    const id = idle ? idle(warmMenu) : window.setTimeout(warmMenu, 2000);
    return () => {
      const cancel = (window as any).cancelIdleCallback as ((id: number) => void) | undefined;
      if (idle && cancel) cancel(id); else window.clearTimeout(id);
    };
  }, [isDesktop]);
  const navigationType = useNavigationType();
  const lastEntry = useRef<string | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const restoreTop = useRef<number | null>(null);
  const account = walletAddress?.toLowerCase();
  const rememberMenu = () => {
    menuReturns.set(location.key, {
      account, tab: menuGroups[menuTab]?.id, query: menuQuery, top: gridRef.current?.scrollTop ?? 0,
    });
    if (menuReturns.size > 32) menuReturns.delete(menuReturns.keys().next().value!);
  };

  // Consume the saved state once. Dismissing the menu normally resets it.
  React.useLayoutEffect(() => {
    const saved = lastEntry.current !== location.key ? menuReturns.get(location.key) : undefined;
    lastEntry.current = location.key;
    if (saved && navigationType === 'POP' && !isOpen) {
      menuReturns.delete(location.key);
      if (!isDesktop && saved.account === account) {
        const index = menuGroups.findIndex(group => group.id === saved.tab);
        setMenuTab(index < 0 ? null : index);
        setMenuQuery(saved.query);
        restoreTop.current = saved.top;
        onOpenChange(true);
        return;
      }
    }
    if (!isOpen) {
      setMenuQuery('');
      setSearchOpen(false);
      setMenuTab(null);
    }
  }, [location.key, navigationType, isOpen, isDesktop, account, menuGroups, firstMenuTab, onOpenChange]);

  const attachGrid = useCallback((node: HTMLDivElement | null) => {
    gridRef.current = node;
    if (node && restoreTop.current !== null) {
      node.scrollTop = restoreTop.current;
      restoreTop.current = null;
    }
  }, []);

  const runFullSearch = useCallback(() => {
    const query = menuQuery.trim();
    if (!query) return;
    addToHistory(query);
    navigate(exploreSearchHref(query));
    closeSearch();
    closeMenu();
  }, [menuQuery, addToHistory, navigate, closeSearch, closeMenu]);
  const { openPostModal, isPostModalOpen, setIsPostModalOpen, postLiveMode, community, postModalMounted } = usePostComposer();

  // Follower and following numbers under your name in the phone menu, like
  // the app's menu header. Falls back to the @handle when the counts are not
  // on the signed-in user yet.
  const countOf = (n: unknown, alt: unknown): number | null =>
    typeof n === 'number' ? n : Array.isArray(n) ? n.length : typeof alt === 'number' ? alt : null;
  const menuFollowers = user ? countOf(user.followers, user.follower_count) : null;
  const menuFollowing = user ? countOf(user.followings, user.following_count) : null;
  // Tapping a count closes the menu and opens that list, as on the profile.
  const [followList, setFollowList] = useState<'followers' | 'following' | null>(null);
  const [followListMounted, setFollowListMounted] = useState(false);
  const openFollowList = (type: 'followers' | 'following') => {
    closeMenu();
    setFollowListMounted(true);
    setFollowList(type);
  };
  const lastFollowListType = useRef<'followers' | 'following'>('followers');
  if (followList) lastFollowListType.current = followList;

  const { pending: signOutPending, requestSignOut, signOutDialog } = useAccountSignOut({ onStart: closeMenu });

  const mobileNavContent = (
    <>
      {/* Pinned top: identity + menu search */}
      <div className="shrink-0">
      {/* Log in Button - shown at top when not authenticated */}
      {!isAuthenticated && (
        <div className="mb-4 pb-4 px-1">
          <LiquidGlassBubble shimmer noBorder className="w-full box-border cursor-pointer border border-white/30 rounded-2xl" onClick={() => { closeMenu(); openPostModal(); }}>
            <div className="flex items-center justify-center gap-2 font-semibold text-base text-white py-1.5">
              <LogIn className="w-5 h-5" />
              {t('sidebar.logIn')}
            </div>
          </LiquidGlassBubble>
        </div>
      )}

      {/* Who is signed in, and what they hold. The chip opens the wallet.
          The sheet's X sits in this row, the same size and style as the account switcher. */}
      {isAuthenticated && user && (
        <div className="mb-3 flex items-center gap-2.5 px-1">
          <Avatar className="h-11 w-11 flex-shrink-0">
            {user.avatarImageUrl && user.address && (
              <AvatarImage src={buildAvatarUrl(user.address, user.avatarImageUrl)} alt="" className="object-cover" />
            )}
            <AvatarFallback className="bg-zinc-700 text-white text-sm font-medium">
              {(user.displayName || user.username)?.charAt(0).toUpperCase() || 'U'}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="flex min-w-0 text-[15px] font-semibold text-white">
              <BadgedName address={user.address} badgeBalance={user.badgeBalance} username={user.username} lookupId={user.username || user.address}>
                {user.displayName || user.username}
              </BadgedName>
            </p>
            {menuFollowers != null || menuFollowing != null ? (
              <p data-testid="menu-follow-counts" className="flex min-w-0 flex-wrap items-center gap-x-2.5 text-[13px] font-semibold text-zinc-400 tabular-nums">
                <button type="button" data-testid="menu-followers" onClick={() => openFollowList('followers')} className="flex min-w-0 items-center gap-1 py-1 -my-1 text-left">
                  <span className="flex-shrink-0 font-bold text-zinc-200">{compactCount(menuFollowers ?? 0)}</span>
                  <span className="min-w-0 truncate">{countWord(t('profile.followers'), menuFollowers)}</span>
                </button>
                {/* No dot between: on a narrow phone Following drops to its own
                    line instead of running under the balance chip. */}
                <button type="button" data-testid="menu-following" onClick={() => openFollowList('following')} className="flex min-w-0 items-center gap-1 py-1 -my-1 text-left">
                  <span className="flex-shrink-0 font-bold text-zinc-200">{compactCount(menuFollowing ?? 0)}</span>
                  <span className="min-w-0 truncate">{t('profile.following')}</span>
                </button>
              </p>
            ) : user.username && <p className="truncate text-[13px] text-zinc-400">@{user.username}</p>}
          </div>
          {/* Every other account saved on this device, one tap away. */}
          <Suspense fallback={null}>
            <MenuAccountSwitcher onNavigate={closeMenu} />
          </Suspense>
          <button
            type="button"
            onClick={closeMenu}
            aria-label={t('common.close', 'Close')}
            data-menu-chip
            data-drawer-close
            className="-ml-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-zinc-200"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>
      )}

      {/* Menu search — filters the list below. Content search is one row away
          via the hand-off at the bottom, which runs whatever is typed on
          Explore rather than leaving the field as a dead end. */}
      {!showSearchField ? (
        <div className="mb-3 flex items-stretch gap-1.5 px-1">
          <button
            type="button"
            // Focus inside the tap itself, or iOS will not raise the keyboard.
            onClick={() => { flushSync(() => setSearchOpen(true)); searchInputRef.current?.focus(); }}
            aria-label={t('sidebar.searchMenu')}
            data-menu-search-button
            data-search-surface
            className="flex w-[42px] flex-none items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-200 transition-colors active:bg-white/10"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
          {menuTabs}
        </div>
      ) : (
      <div data-vaul-no-drag className="relative mb-3 px-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
        <input
          ref={searchInputRef}
          type="text"
          value={menuQuery}
          onChange={(e) => setMenuQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); runFullSearch(); }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSearch(); }
          }}
          placeholder={t('sidebar.searchMenu')}
          aria-label={t('sidebar.searchMenu')}
          data-menu-search
          data-search-surface
          className="w-full h-[42px] pl-10 pr-11 rounded-xl bg-white/5 border border-white/10 text-[16px] text-white caret-current placeholder:text-zinc-500 outline-none transition-colors"
        />
        {(menuQuery || (tabsHeader && searchOpen)) && (
          <button
            type="button"
            onClick={closeSearch}
            aria-label={t('sidebar.clearSearch')}
            className="absolute inset-y-0 right-1 w-[42px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      )}
      {searchOnTop && !menuQuery.trim() && menuTabs && <div className="mb-3 flex min-h-[42px] items-stretch px-1">{menuTabs}</div>}

      </div>

      {/* A downward pull can dismiss from the top of the grid. A held tile
          keeps its reorder gesture. */}
      <div ref={attachGrid} data-vaul-no-drag data-drawer-pull
        onClickCapture={event => {
          if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
          if (link && !link.target && link.origin === window.location.origin && link.href !== window.location.href) {
            rememberMenu();
          }
        }}
        className="-mx-1 -mt-1 pt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-2 [touch-action:pan-y]">
      {/* Navigation tiles */}
      <AfterPaint now={restoreTop.current !== null}>
      <Suspense fallback={null}>
      <MobileMenuLayout
        layout={menuLayout}
        groups={menuGroups}
        flatItems={visibleNavItems}
        searching={!!menuQuery.trim()}
        activeTab={menuTab}
        onTabChange={setMenuTab}
        currentPath={menuPath(location.pathname)}
        notificationCount={notificationCount}
        messageCount={messagesUnread}
        onNavigate={closeMenu}
      />
      </Suspense>
      </AfterPaint>

      {menuQuery && (
        <>
          {visibleNavItems.length === 0 && (
            menuQuery.trim().length >= 2
              ? <Suspense fallback={null}><SearchRequestPrompt query={menuQuery} source="menu" onNavigate={closeMenu} className="mt-1" /></Suspense>
              : <p className="px-3 py-3 text-sm text-zinc-500">{t('sidebar.noMenuMatches')}</p>
          )}
          <button
            type="button"
            onClick={runFullSearch}
            className="mt-2 flex w-full items-center gap-3 px-3 py-3 rounded-xl text-left text-sm text-zinc-400 border-t border-white/10 hover:text-white hover:bg-white/5 transition-colors"
          >
            <Search className="w-[18px] h-[18px] flex-shrink-0" />
            <span className="truncate">{t('sidebar.searchDehubFor', { query: menuQuery.trim() })}</span>
            <CornerDownLeft className="w-4 h-4 ml-auto flex-shrink-0 opacity-60" />
          </button>
        </>
      )}

      </div>

      {/* Pinned bottom: account actions - only shown when authenticated */}
      {isAuthenticated && (
        <div data-vaul-no-drag data-menu-footer className="shrink-0 -mx-4 space-y-1 border-t border-white/10 px-4 pt-2">
          {/* Log out, your balance in the middle, and Post. */}
          <div className="-mx-1.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center">
            <button
              type="button"
              onClick={requestSignOut}
              disabled={signOutPending}
              className="flex h-12 items-center gap-2 justify-self-start whitespace-nowrap rounded-xl px-2.5 text-[15px] font-medium text-zinc-400 hover:text-white transition-colors"
            >
              <LogOut className="w-5 h-5" />
              {t('sidebar.logOut')}
            </button>
            {Number.isFinite(walletBalance) && (walletBalance > 0 || legacyBalance > 0) && (
              <div data-menu-balance className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setBalanceHidden(!balanceHidden)}
                  aria-label={balanceHidden ? t('wallet.showBalance', 'Show balance') : t('wallet.hideBalance', 'Hide balance')}
                  aria-pressed={balanceHidden}
                  className="grid h-11 w-9 place-items-center rounded-xl text-zinc-400 transition-colors [@media(hover:hover)]:hover:text-white"
                >
                  {balanceHidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  data-menu-chip
                  onClick={() => { rememberMenu(); closeMenu(); navigate('/app/wallet'); }}
                  aria-label={balanceHidden ? t('nav.wallet') : `${t('nav.wallet')} ${walletBalance.toLocaleString()}`}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-[13px] font-semibold text-white tabular-nums"
                >
                  <DhbCoin className="h-4 w-4 align-middle" />
                  {/* Compact from 10k up, so it always fits between Log out and Post. */}
                  {balanceHidden ? HIDDEN_BALANCE : walletBalance >= 10_000 ? compactCount(walletBalance) : walletBalance.toLocaleString()}
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => { closeMenu(); openPostModal(); }}
              aria-label={t('sidebar.post')}
              title={t('sidebar.post')}
              className="col-start-3 flex h-12 w-12 items-center justify-center justify-self-end text-white hover:text-zinc-300 transition-colors"
            >
              <PenSquare className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </>
  );

  const railSpace = <div aria-hidden="true" className={isCollapsed ? 'hidden lg:block w-[68px] shrink-0' : 'hidden lg:block w-[231px] shrink-0'} />;
  return (
    <>
      {signOutDialog}
      {/* Mobile Header with Drawer */}
      <MobileHeader isOpen={isOpen} onOpenChange={onOpenChange} onPress={warmMenu}>
        {mobileNavContent}
      </MobileHeader>

      {/* Desktop Sidebar. Its root is `hidden lg:flex`, so below lg it was a
          fully rendered, fully hidden tree: on a phone 563 of the home page's
          3,672 DOM nodes sat inside display:none desktop chrome, all built and
          diffed by React on every boot. Mounting it only on a desktop viewport
          skips that work; the hook is live, so a rotation or resize past lg
          mounts it at that moment, exactly where the CSS would have revealed
          it. Same gate the right rail uses. */}
      {isDesktop && theme === 'scroller' ? <Suspense fallback={<div aria-hidden="true" className="scroller-menu-host" />}><ScrollerRail onCreate={openPostModal} /></Suspense> : isDesktop ? <Suspense fallback={railSpace}><DesktopSidebar onPostClick={openPostModal} onSignOut={requestSignOut} /></Suspense> : railSpace}

      {followListMounted && (user?.address || walletAddress) && (
        <Suspense fallback={null}>
          <FollowersListDrawer
            open={followList != null}
            onOpenChange={(open) => { if (!open) setFollowList(null); }}
            profileAddress={user?.address || walletAddress || ''}
            listType={lastFollowListType.current}
          />
        </Suspense>
      )}

      {/* Post Modal */}
      {postModalMounted && (
        <Suspense fallback={null}>
          <PostModal isOpen={isPostModalOpen} onClose={() => setIsPostModalOpen(false)} initialLiveMode={postLiveMode} initialCategory={community} />
        </Suspense>
      )}
    </>
  );
}
