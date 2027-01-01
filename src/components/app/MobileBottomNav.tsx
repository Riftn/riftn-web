import FileText from "@/components/ui/cut-icons/blog";
import { isPhoneWelcome, supportsPhoneWelcome, watchPhoneWelcome } from '@/hooks/use-welcome-focus';
import { useBottomNavHeld } from '@/lib/bottom-nav-hold';
import { setPublicChatOnBar } from '@/lib/public-chat-on-bar';
import { getFeedSearchState, parkFeedSearch } from '@/lib/feed-search';
import { postingCommunity } from '@/lib/posting-community';
import Film from "@/components/ui/cut-icons/editor";
import { immersiveShortsEntry } from '@/lib/immersive-shorts';
import Shorts from "@/components/ui/cut-icons/shorts";
import Zap from "@/components/ui/cut-icons/superpowers";
import { useTranslation as _useCopy } from 'react-i18next';
import React, { Suspense, lazy, useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { StageNavChip } from './spaces/StageNavChip';
import { useStage } from '@/contexts/StageContext';
import { revealNavChrome, useScrollDirection } from '@/hooks/use-scroll-direction';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { useShortsEnabled } from '@/contexts/ShortsEnabledContext';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { isHomePath, isOnLiveFeed } from '@/lib/home-path';
import { menuPath } from '@/lib/menu-path';
import { isHomeFeedRoute } from '@/lib/home-routes';
import { disarmHomeNavIntent, resolveHomeNavIntent } from '@/lib/home-nav-intent';
import { scrollDocumentToSmooth } from '@/lib/document-scroll';
import Mic from "@/components/ui/cut-icons/mic";
import Plug from "@/components/ui/cut-icons/connect";
import Star from "@/components/ui/cut-icons/new-members";
import GlossaryIcon from "@/components/ui/cut-icons/glossary";
import Tv from "@/components/ui/cut-icons/live-tv";
import Store from "@/components/ui/cut-icons/store";
import AtSign from "@/components/ui/cut-icons/usernames";
import Megaphone from "@/components/ui/cut-icons/advertising";
import ArrowDownToLine from "@/components/ui/cut-icons/converter";
import Target from "@/components/ui/cut-icons/target";
import Handshake from "@/components/ui/cut-icons/affiliate";
import { Gavel, IdCard, ScrollText, Loader2 } from "lucide-react";
import Trophy from "@/components/ui/cut-icons/leaderboard";
import AssistantNavIcon from '@/components/ui/AssistantNavIcon';
import Wallet from "@/components/ui/cut-icons/wallet";
import MarketBasket from "@/components/ui/cut-icons/market";
import BookOpen from "@/components/ui/cut-icons/docs";
import Lightbulb from "@/components/ui/cut-icons/feature-requests";
import Briefcase from "@/components/ui/cut-icons/bounties";
import Users from "@/components/ui/cut-icons/communities";
import CalendarDays from "@/components/ui/cut-icons/events";
import Vault from "@/components/ui/cut-icons/staking";
import ShieldCheck from "@/components/ui/cut-icons/security";
import Landmark from "@/components/ui/cut-icons/dao";
import Map from "@/components/ui/cut-icons/guide";
import BarChart3 from "@/components/ui/cut-icons/stats";
import Gamepad2 from "@/components/ui/cut-icons/arcade";

import Home from "@/components/ui/cut-icons/home";
import MessageSquare from "@/components/ui/cut-icons/messages";
import Chat from "@/components/ui/cut-icons/chat";
import MessageEnvelope from "@/components/ui/cut-icons/message-envelope";
import { MessagesNavGlyph } from '@/components/app/navigation/MessagesNavGlyph';
import Plus from "@/components/ui/cut-icons/add";
import Camera from "@/components/ui/cut-icons/camera";
import { useNavBarColour, useNavCentre, useNavFives, useNavShrink } from "@/lib/nav-bar-style";
import riftnMark from '@/assets/dehub-mark-tight.png';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useChristmasDecor } from '@/lib/christmas-decor';
import { LazyXmasGiftIcon, LazyXmasHomeIcon, LazyXmasPillDecor } from '@/components/app/christmas/xmas-decor-lazy';
// "My badge colour" only: reads your badge tier, so it loads when picked.
const NavBadgeTint = lazy(() => import("@/components/app/NavBadgeTint"));
import "@/styles/nav-gold.css";
import User from "@/components/ui/cut-icons/profile";
import Search from "@/components/ui/cut-icons/search";
import Bookmark from "@/components/ui/cut-icons/save";
import Settings from "@/components/ui/cut-icons/settings-cog";
import Creator from "@/components/ui/cut-icons/creator";
import Bell from "@/components/ui/cut-icons/alerts";

import { cn } from '@/lib/utils';
import { preloadRoute } from '@/lib/route-preload';
import { warmPostComposer } from '@/lib/preload-post-composer';
import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
// Lazy: the composer pulls minting/wallet contract code — a static import
// here (eager via AppLayout) would land it in the entry bundle
// (scripts/check-entry-bundle.mjs fails the build if that happens).
const PostModal = React.lazy(() =>
  import('@/features/post/PostModal').then(m => ({ default: m.PostModal }))
);
import { AuthPrompt } from './AuthPrompt';
import { useAuth } from '@/contexts/AuthContext';
import { isOwnProfilePath } from '@/lib/own-profile-path';
import { openStageModal } from '@/contexts/StageContext';
import { useDmUnreadCount as useTotalUnreadCount } from '@/lib/dm-unread-store';
import { usePublicChatMenuCount } from '@/hooks/use-public-chat-unread';
import { useUnreadNotificationCount } from '@/hooks/use-notifications';
import { useCustomUnreadCount } from '@/hooks/use-custom-notifications';
import { useTranslation } from 'react-i18next';
import { isKidsModePath } from '@/constants/app.constants';
import { isKidsModeLocked } from '@/lib/kids-mode-lock';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { applyNavOrder, liveNavId } from '@/lib/nav-order';
import { useNavOrderEditor } from '@/hooks/use-nav-order';
import { useDragReorder } from '@/hooks/use-drag-reorder';

// Tapped tab: a quick press-in and settle on the icon only, skipped under reduced motion.
function popNavGlyph(tab: HTMLElement) {
  const glyph = tab.querySelector<HTMLElement>('[data-nav-glyph]');
  if (!glyph?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  glyph.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(0.82)', offset: 0.35 }, { transform: 'scale(1.06)', offset: 0.7 }, { transform: 'scale(1)' }],
    { duration: 320, easing: 'cubic-bezier(0.25,0.8,0.25,1)' },
  );
}

/** The composer's code is on its way after a first tap: the + breathes until it is there. */
function ComposerOnItsWay() {
  useEffect(() => {
    const plus = document.querySelector<HTMLElement>('[data-bottom-nav] [data-nav-create]');
    const breath = plus?.animate?.([{ opacity: 1 }, { opacity: 0.45 }, { opacity: 1 }], { duration: 900, delay: 250, iterations: Infinity });
    return () => breath?.cancel();
  }, []);
  return null;
}

// Every link in this bar is an icon and nothing else, so without a name each
// one reads to a screen reader as "link" — 25 of them on the 2026-09-02
// Lighthouse run. The English `label` below is the lookup key for the
// existing nav strings, which is also what the desktop sidebar shows.
export const BAR_LABEL_KEYS: Record<string, string> = {
  Home: 'nav.home',
  Explore: 'nav.explore',
  Messages: 'nav.messages',
  AI: 'nav.assistant',
  Editor: 'creator.editor',
  Creator: 'commandCentre.creator',
  Profile: 'nav.profile',
  Notifications: 'nav.notifications',
  Arcade: 'nav.arcade',
  Events: 'nav.events',
  // The feature's own title, so the nav says what the page it opens says.
  Stages: 'stages.title',
  Command: 'nav.commandCentre',
  Wallet: 'nav.wallet',
  Staking: 'nav.staking',
  SuperPowers: 'superpowers.title',
  Governance: 'nav.governance',
  DAO: 'nav.dao',
  Leaderboard: 'nav.leaderboard',
  Bookmarks: 'nav.bookmarks',
  Settings: 'nav.settings',
  Features: 'nav.featureRequests',
  Feedback: 'stats.feedback.title',
  Guide: 'nav.guide',
  Stats: 'nav.stats',
  Docs: 'nav.docs',
  Blog: 'nav.blog',
  Careers: 'nav.careers',
  Glossary: 'nav.glossary',
  Prompt: 'nav.prompt',
  Communities: 'nav.communities',
  'Live chat': 'publicChat.title',
  'Moderation': 'nav.moderation',
  'Connect AI': 'nav.connectAi',
  'Creators': 'nav.creators',
  Import: 'converter.import',
  'Compare Riftn': 'nav.compareRiftn',
  'Live TV': 'nav.liveTv',
  'Stores': 'stores.title',
  'Usernames': 'usernames.title',
  'Accounts': 'accounts.title',
  'Bounties': 'work.title',
  'Affiliate': 'nav.affiliate',
  'Advertising': 'nav.advertising',
  'Advertise on Riftn': 'ads.advertiseOnDehub',
  // NFTs & Fractions. Saved bars that still hold the old Market id
  // (fractions.title) map to it through liveNavId.
  'NFT Market': 'fractions.tabCollect',
};

type MobileNavItem = {
  icon: React.ComponentType<{ className?: string }>;
  themedIcon?: ThemeIconKey;
  label: string;
  path: string;
  requiresAuth?: boolean;
};

/** The public chat room itself, not the Messages list it lives in. */
const LIVE_CHAT_PATH = '/app/messages?chat=public';

const SCROLL_NAV_ITEMS = [
  // First thing past the main five: one swipe and a tap into the room.
  { icon: Chat, label: 'Live chat', path: LIVE_CHAT_PATH },
  { icon: Settings, label: 'Settings', path: '/app/settings' },
  { icon: Film, label: 'Editor', path: '/editor' },
  { icon: Creator, label: 'Creator', path: '/creator' },
  { icon: User, label: 'Profile', path: '/app/profile', requiresAuth: true },
  { icon: Bell, label: 'Notifications', path: '/app/notifications' },
  { icon: CalendarDays, label: 'Events', path: '/app/events' },
  { icon: Mic, label: 'Stages', path: '/stages' },
  { icon: Wallet, label: 'Wallet', path: '/app/wallet' },
  { icon: Vault, label: 'Staking', path: '/app/stake' },
  { icon: Zap, label: 'SuperPowers', path: '/app/superpowers' },
  { icon: ShieldCheck, label: 'Governance', path: '/governance' },
  { icon: Gavel, label: 'Moderation', path: '/moderation' },
  { icon: Landmark, label: 'DAO', path: '/dao' },
  { icon: Trophy, label: 'Leaderboard', path: '/app/leaderboard' },
  { icon: Bookmark, label: 'Bookmarks', path: '/app/bookmarks' },
  { icon: Lightbulb, label: 'Features', path: '/build' },
  { icon: MessageSquare, label: 'Feedback', path: '/feedback' },
  { icon: Map, label: 'Guide', path: '/guide' },
  { icon: BarChart3, label: 'Stats', path: '/stats' },
  { icon: Plug, label: 'Connect AI', path: '/connect' },
  { icon: BookOpen, label: 'Docs', path: '/docs' },
  { icon: FileText, label: 'Blog', path: '/docs/blog' },
  { icon: Briefcase, label: 'Careers', path: '/app/jobs' },
  { icon: Star, label: 'Creators', path: '/creators' },
  { icon: ArrowDownToLine, label: 'Import', path: '/converter' },
  { icon: GlossaryIcon, label: 'Glossary', path: '/app/glossary' },
  { icon: ScrollText, label: 'Compare Riftn', path: '/compare' },
  { icon: Gamepad2, label: 'Arcade', path: '/arcade' },
  { icon: Users, label: 'Communities', path: '/app/communities' },
  { icon: Tv, label: 'Live TV', path: '/tv' },
  { icon: Store, label: 'Stores', path: '/app/stores' },
  { icon: AtSign, label: 'Usernames', path: '/usernames' },
  // NFTs is the page's default tab; a bare path keeps the active check simple.
  { icon: MarketBasket, label: 'NFT Market', path: '/fractions' },
  { icon: IdCard, label: 'Accounts', path: '/accounts' },
  { icon: Target, label: 'Bounties', path: '/work' },
  { icon: Handshake, label: 'Affiliate', path: '/affiliate', requiresAuth: true },
  { icon: Megaphone, label: 'Advertise on Riftn', path: '/advertise' },
  { icon: Megaphone, label: 'Advertising', path: '/app/ads', requiresAuth: true },
] satisfies MobileNavItem[];

/**
 * The whole bar as one list, in its default order: Home, Messages, (Create),
 * AI, Explore on the first screen, then everything reached by scrolling. Hold
 * any icon and drag to rearrange (hooks/use-drag-reorder); Create stays put in
 * the middle of the first screen and the rest flow around it.
 */
export const BAR_ITEMS: MobileNavItem[] = [
  { icon: Home, label: 'Home', path: '/app' },
  { icon: MessageEnvelope, label: 'Messages', path: '/app/messages' },
  { icon: AssistantNavIcon, label: 'AI', path: '/app/assistant' },
  { icon: Search, label: 'Explore', path: '/app/explore' },
  ...SCROLL_NAV_ITEMS,
];
const CREATE_ID = 'create';
const CREATE_SLOT = 2;
/** Saved under the destination's i18n key, which the app's bar shares. */
/** Slots the pill shows without scrolling (each is w-1/5). */
const VISIBLE_BAR_SLOTS = 5;
export const barItemId = (item: MobileNavItem) => item.label === 'Compare Riftn'
  ? item.label
  : liveNavId(BAR_LABEL_KEYS[item.label] ?? item.label);
/** The bar's default order. */
export const DEFAULT_BAR_IDS = BAR_ITEMS.map(barItemId);
const EXPLORE_ID = liveNavId('nav.explore');
const NOTIFICATIONS_ID = liveNavId('nav.notifications');
const PROFILE_ID = liveNavId('nav.profile');

/**
 * Drop everything off the Kids Mode allowlist. Explore stays, as it always
 * has on this bar.
 */
export function kidsBar(items: MobileNavItem[], locked: boolean): MobileNavItem[] {
  return locked ? items.filter(item => item.label === 'Explore' || isKidsModePath(item.path)) : items;
}

/** The bar's slots in order, Create included. Scroller and Immersive fix the first five. */
export function barOrderWithCreate(ids: string[], fixedFirst: 'scroller' | 'immersive' | null): string[] {
  if (fixedFirst) {
    // Scroller has Explore at its top right, so the bar carries notifications.
    const first = [liveNavId('nav.home'), fixedFirst === 'scroller' ? NOTIFICATIONS_ID : EXPLORE_ID, CREATE_ID, liveNavId('nav.messages'), PROFILE_ID];
    return [...first, ...ids.filter(id => !first.includes(id))];
  }
  const out = [...ids];
  out.splice(Math.min(CREATE_SLOT, out.length), 0, CREATE_ID);
  return out;
}

/* Opening the folded bar puts the full bar's Home tab right under the finger,
   so the lift of that same touch would land on it and scroll the feed to the
   top. Swallow that one click; the feed stays where it was. */
function unfoldNavBar(): void {
  let timer = 0;
  const stop = () => {
    window.removeEventListener('click', eat, true);
    window.clearTimeout(timer);
  };
  const eat = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    stop();
  };
  window.addEventListener('click', eat, true);
  timer = window.setTimeout(stop, 700);
  revealNavChrome();
}

export function MobileBottomNav() {
  const { t: _copy } = _useCopy();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { t } = useTranslation();
  const { theme, themeChoice } = useAppTheme();
  const { shortsEnabled } = useShortsEnabled();
  // Christmas decorations (Settings > Appearance): snowy Home, a gift on
  // Create, snow on the bar and lights under it. Off by default.
  const seasonal = useChristmasDecor();
  const navCentre = useNavCentre(themeChoice === 'colourful');
  const navColour = useNavBarColour();
  const { currentSpace, isConnected, isModalOpen } = useStage();
  const hasStageChip = !!currentSpace && isConnected && !isModalOpen && !isKidsModeLocked();
  // Subscribed, not just read: `kidsNav` below calls `isKidsModeLocked()`
  // directly, and without a hook holding that value this bar would keep its
  // adult destinations until something else happened to re-render it.
  const kidsLocked = useKidsModeLock();
  const scroller = theme === 'scroller' && !kidsLocked;
  const media = scroller || (theme === 'immersive' && !kidsLocked);
  const xmas = seasonal && !media;
  const navLabel = (label: string) => label === 'Shorts'
    ? _copy("copy.3c784a16cf27", { defaultValue: "Shorts" }) : t(BAR_LABEL_KEYS[label] ?? label, label);

  // The person's own order (account when signed in, this device otherwise).
  const { order: savedBarOrder, save: saveBarOrder } = useNavOrderEditor('bar', DEFAULT_BAR_IDS);
  const barItems = useMemo(
    () => applyNavOrder(kidsBar(BAR_ITEMS, kidsLocked), savedBarOrder, barItemId),
    [savedBarOrder, kidsLocked],
  );
  // Keep the fixed primary order while using each destination's artwork.
  const barById = useMemo(() => {
    const map = new globalThis.Map(barItems.map(item => [barItemId(item), item]));
    if (media && !scroller && shortsEnabled) {
      map.set(EXPLORE_ID, { icon: Shorts, label: 'Shorts', path: '/shorts' });
    }
    return map;
  }, [barItems, media, scroller, shortsEnabled]);
  const barIds = useMemo(() => barItems.map(barItemId), [barItems]);
  const onBarCommit = useCallback((next: string[]) => saveBarOrder(next), [saveBarOrder]);
  const { order: liveBarOrder, draggingId: barDraggingId, itemProps: barDragProps } = useDragReorder({
    ids: barIds,
    onCommit: onBarCommit,
    liftScale: 1.08,
    axis: 'x',
  });
  const barOrder = useMemo(
    () => barOrderWithCreate(liveBarOrder, scroller ? 'scroller' : media ? 'immersive' : null),
    [liveBarOrder, media, scroller],
  );

  const dmUnread = useTotalUnreadCount();
  const publicChatUnread = usePublicChatMenuCount();
  // Public Chat unread shows on the envelope only while Public Chat has no icon
  // of its own in the visible part of the pill; once it does, it carries its own count.
  const publicChatOnBar = useMemo(() => {
    const liveChat = barItems.find(item => item.path === LIVE_CHAT_PATH);
    const at = liveChat ? barOrder.indexOf(barItemId(liveChat)) : -1;
    return at >= 0 && at < VISIBLE_BAR_SLOTS;
  }, [barItems, barOrder]);
  const messagesUnread = dmUnread + (publicChatOnBar ? 0 : publicChatUnread);
  useEffect(() => { setPublicChatOnBar(publicChatOnBar); }, [publicChatOnBar]);
  // Same badge sources as DesktopSidebar — keep the two navs in sync
  const { data: unreadCount } = useUnreadNotificationCount();
  const { data: customUnread } = useCustomUnreadCount();
  const totalNotifUnread = (unreadCount?.total ?? 0) + (customUnread ?? 0);
  const navVisible = useScrollDirection();
  // On-screen keyboard up → hide the nav entirely; typing surfaces (chat)
  // reclaim its space so the screen splits between messages and composer.
  const keyboardOpen = useKeyboardOpen();
  // An open conversation hides it too: its reply strip (orb + drafts) fills
  // the band the pill would float over, and the thread has its own way back.
  const chatOpen =
    location.pathname === '/app/messages' &&
    new URLSearchParams(location.search).get('chat') === '1';
  // A community chat's message box sits where the pill floats.
  const navHeld = useBottomNavHeld();
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [postLiveMode, setPostLiveMode] = useState<'video' | undefined>();
  const [community, setCommunity] = useState<string | undefined>();
  // Mount on first open, keep mounted afterwards (close animation).
  const [postModalMounted, setPostModalMounted] = useState(false);
  useEffect(() => {
    if (isPostModalOpen) setPostModalMounted(true);
  }, [isPostModalOpen]);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const [isHomeRefreshing, setIsHomeRefreshing] = useState(false);
  const homeRefreshTimerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Keep the entire saved order, link targets, labels and snap points live.
  // Two screens of artwork cover the five visible slots and the swipe hint.
  const [firstScreens, setFirstScreens] = useState(isPhoneWelcome);
  const drawAll = useCallback(() => setFirstScreens(false), []);
  useEffect(() => {
    if (firstScreens) return watchPhoneWelcome(drawAll);
  }, [firstScreens, drawAll]);
  const limitArt = firstScreens && !isAuthenticated && !barDraggingId && supportsPhoneWelcome(theme);

  useEffect(() => {
    if (media && scrollRef.current) scrollRef.current.scrollLeft = 0;
  }, [media, theme, location.pathname]);
  // First-visit scroll hint: the icons lean left and back to show there are more.
  // Only once the page has settled (no skeleton or loader on screen, nobody
  // scrolling), so the bar never slides about while the page is still filling in.
  // Less than one icon's width, and drawn off the main thread: scrolled two
  // icons along on a slow phone it jumped there in one frame, and read as the
  // whole bar being swapped for another.
  useEffect(() => {
    if (media) return;
    const HINT_KEY = 'dehub_nav_scroll_hint_seen';
    try { if (localStorage.getItem(HINT_KEY)) return; } catch { return; }

    let timer: number | undefined;
    let lastScrollAt = 0;
    const onScroll = () => { lastScrollAt = performance.now(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    const pageBusy = () =>
      document.readyState !== 'complete' ||
      !!document.querySelector('[data-skeleton], [data-dehub-loader]') ||
      performance.now() - lastScrollAt < 1200;

    let tries = 0;
    const attempt = () => {
      const el = scrollRef.current;
      if (!el || el.scrollWidth <= el.clientWidth) return;
      if (pageBusy() && ++tries < 20) { timer = window.setTimeout(attempt, 700); return; }

      try { localStorage.setItem(HINT_KEY, 'true'); } catch { /* private mode */ }
      if (el.scrollLeft > 0) return;
      const lean = document.documentElement.dir === 'rtl' ? 34 : -34;
      const easing = 'cubic-bezier(0.45,0,0.1,1)';
      // The five on screen and the next ones; the bar holds forty more past its edge.
      for (const icon of [...el.children].slice(0, 7)) {
        icon.animate?.(
          [{ transform: 'none', easing }, { transform: `translateX(${lean}px)`, offset: 0.5, easing }, { transform: 'none' }],
          1100,
        );
      }
    };
    timer = window.setTimeout(attempt, 1500);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [media]);


  const inReels = !!immersiveShortsEntry(theme, location.pathname, location.search);
  const handleNavClick = (e: React.MouseEvent, path: string) => {
    if (inReels && path === '/app') {
      // The dedicated player has no active Home tab listener.
      window.dispatchEvent(new CustomEvent('switch-home-tab', { detail: 'home' }));
      return;
    }
    // On another feed (Videos, Shorts, Music...) Home goes back to the Home feed.
    if (path === '/app' && isHomeFeedRoute(location.pathname) && getFeedSearchState().open) {
      // A feed search is up: Home puts it away (words kept for the next open)
      // and shows the Home feed, rather than searching Home or refreshing.
      e.preventDefault();
      parkFeedSearch();
      let tab = 'home';
      try { tab = JSON.parse(sessionStorage.getItem('home-feed-state') || '{}')?.tab || 'home'; } catch { /* ignore */ }
      // Selecting the tab already lit would open its search again.
      if (tab !== 'home') window.dispatchEvent(new CustomEvent('home-feed-select', { detail: 'home' }));
      scrollDocumentToSmooth();
      return;
    }
    if (path === '/app' && isHomeFeedRoute(location.pathname)) {
      let tab = 'home';
      try { tab = JSON.parse(sessionStorage.getItem('home-feed-state') || '{}')?.tab || 'home'; } catch { /* ignore */ }
      if (tab !== 'home' || !isHomePath(location.pathname)) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('home-feed-select', { detail: 'home' }));
        scrollDocumentToSmooth();
        return;
      }
    }
    if (path === '/app' && isHomePath(location.pathname)) {
      e.preventDefault();
      // First click on Home while already on Home just returns to the top —
      // refetching the feed on that click is what made this button feel slow
      // next to the feed tab strip. A second click refreshes.
      if (resolveHomeNavIntent(true) !== 'refresh') {
        scrollDocumentToSmooth();
        return;
      }
      window.dispatchEvent(new CustomEvent('home-refresh'));
      setIsHomeRefreshing(true);
      if (homeRefreshTimerRef.current) window.clearTimeout(homeRefreshTimerRef.current);
      homeRefreshTimerRef.current = window.setTimeout(() => setIsHomeRefreshing(false), 900);
      navigate('/app');
    }
  };

  // Leaving home disarms the second click, so arriving back on the feed never
  // lands on a click that refetches.
  const onHome = isHomePath(location.pathname);
  const activePath = menuPath(location.pathname);
  // Off while an icon is dragged to a new place: the bar scrolls under the finger.
  const fives = useNavFives() && !media && !barDraggingId;
  const foldHome = useNavShrink() && !media && onHome && !hasStageChip && !barDraggingId;
  const compact = foldHome && !navVisible;
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.inert = compact;
  }, [compact]);
  useEffect(() => {
    if (!onHome) disarmHomeNavIntent();
  }, [onHome]);

  useEffect(() => () => {
    if (homeRefreshTimerRef.current) window.clearTimeout(homeRefreshTimerRef.current);
  }, []);

  const handleProtectedNavClick = (e: React.MouseEvent, path: string, requiresAuth?: boolean) => {
    if (requiresAuth && !isAuthenticated) {
      e.preventDefault();
      setShowAuthPrompt(true);
      return;
    }
    handleNavClick(e, path);
  };

  const onRequests = /^\/build\/?$/i.test(location.pathname);
  const warmCreate = () => {
    if (isAuthenticated && !onRequests) warmPostComposer();
  };
  useEffect(() => {
    if (!isAuthenticated || !onHome || scroller) return;
    const open = () => {
      setPostLiveMode(undefined);
      setCommunity(postingCommunity());
      setIsPostModalOpen(true);
    };
    window.addEventListener('home-swipe-create', open);
    return () => window.removeEventListener('home-swipe-create', open);
  }, [isAuthenticated, onHome, scroller]);
  const handleCreateClick = () => {
    if (!isAuthenticated) {
      setShowAuthPrompt(true);
      return;
    }
    if (onRequests) {
      const params = new URLSearchParams(location.search);
      params.set('compose', 'request');
      navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true, state: location.state });
      return;
    }
    setPostLiveMode(isOnLiveFeed(location.pathname) ? 'video' : undefined);
    setCommunity(postingCommunity());
    setIsPostModalOpen(true);
  };



  return (
    <>
      <div
        data-bottom-nav
        data-media-nav={media ? theme : undefined}
        className={cn("lg:hidden fixed bottom-0 left-0 right-0 z-50 p-2 transition-transform duration-300 ease-in-out", xmas && "pb-4")}
        style={{
          transform: (navVisible || compact || (scroller && onHome) || inReels) && !keyboardOpen && !chatOpen && !navHeld ? 'translateY(0)' : 'translateY(110%)',
          willChange: 'transform',
          containerType: 'inline-size',
          pointerEvents: compact ? 'none' : undefined,
        }}
      >
        <nav
          className={cn("relative bg-zinc-900/10 backdrop-blur-2xl border border-white/10 rounded-2xl mx-auto max-w-[72%] md:max-w-md shadow-xl", hasStageChip && "flex items-center max-w-[calc(72%_+_48px)] md:max-w-[calc(28rem_+_56px)]",
            foldHome && (xmas ? "overflow-clip [overflow-clip-margin:24px]" : "overflow-hidden"),
            foldHome && "pointer-events-auto motion-safe:transition-[width] duration-300 ease-out ml-[14%] md:ml-[calc(50%_-_14rem)]",
            foldHome && (compact ? "w-[50px] md:w-[58px]" : "w-[72%] md:w-[28rem]"))}
        >
          {/* Nav items container */}
          <div 
            key={media ? theme : 'standard'}
            ref={scrollRef}
            onTouchMove={limitArt ? drawAll : undefined}
            onWheel={limitArt ? drawAll : undefined}
            onScroll={limitArt ? drawAll : undefined}
            className={cn("flex min-w-0 flex-1 items-center h-12 md:h-14 overflow-x-auto scrollbar-hide scroll-smooth [--bar-viewport:calc(72cqw_-_2px)] md:[--bar-viewport:calc(28rem_-_2px)] motion-safe:transition-opacity duration-150", compact && "opacity-0 pointer-events-none")}
            aria-hidden={compact || undefined}
            style={{
              scrollSnapType: media || fives ? 'x mandatory' : 'x proximity',
              // Keep the scroll viewport and reordered slots at full width as the pill clips them.
              width: foldHome ? 'var(--bar-viewport)' : undefined,
            }}
          >
            {barOrder.map((id, index) => {
              if (id === CREATE_ID) {
                return (
                  /* Center Create Button - liquid glass bubble. Pinned to the
                     middle of the first screen; everything around it moves. */
                  <button
                    key={CREATE_ID}
                    onClick={handleCreateClick}
                    onPointerDown={warmCreate}
                    onPointerEnter={warmCreate}
                    onFocus={warmCreate}
                    aria-label={onRequests ? t('features.submitDrawerTitle') : _copy("copy.bcf1bfcaa2af", { defaultValue: "Create post" })}
                    className="relative z-10 flex-shrink-0 w-1/5 h-12 md:h-14 flex items-center justify-center text-white"
                  >
                      <div data-nav-create className="w-9 h-9 md:w-10 md:h-10 rounded-xl flex items-center justify-center relative transition-transform duration-300 active:scale-95">
                        {media ? <Plus size={scroller ? 26 : 23} /> : <>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-xl border border-white/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2),0_2px_8px_rgba(0,0,0,0.3)]"
                          style={{
                            // The bar behind it is already the blur; a second one
                            // inside it doubles Safari's work for no visible change.
                            backgroundColor: 'rgba(255,255,255,0.18)',
                          }}
                        />
                        {/* Scroller keeps its plain plus on the accent key: the
                            filled gift read as a black block on it. */}
                        {xmas && !scroller ? (
                          <LazyXmasGiftIcon
                            className="w-6 h-6 md:w-7 md:h-7 relative"
                            style={{ color: '#ffffff', zIndex: 10 }}
                            fallback={<Plus className="w-7 h-7 md:w-8 md:h-8 relative" style={{ color: '#ffffff', zIndex: 10 }} />}
                          />
                        ) : !scroller && navCentre === 'riftn' ? (
                          <span
                            aria-hidden="true"
                            data-nav-mark
                            className="relative z-10 h-6 w-5"
                            style={{
                              backgroundColor: 'var(--nav-hi, currentColor)',
                              mask: `url(${riftnMark}) center / contain no-repeat`,
                              WebkitMask: `url(${riftnMark}) center / contain no-repeat`,
                            }}
                          />
                        ) : !scroller && navCentre === 'camera' ? (
                          <Camera
                            data-nav-create-camera
                            className="w-6 h-6 md:w-7 md:h-7 relative"
                            style={{ color: '#ffffff', zIndex: 10 }}
                          />
                        ) : (
                          <Plus
                            className="w-7 h-7 md:w-8 md:h-8 relative"
                            style={{ color: '#ffffff', zIndex: 10 }}
                          />
                        )}
                        </>}
                      </div>
                  </button>
                );
              }
              const item = barById.get(id);
              if (!item) return null;
              const drag = media ? { style: {} } : barDragProps(id);
              const inPublicChat = location.pathname === '/app/messages' &&
                new URLSearchParams(location.search).get('chat') === 'public';
              const isActive = inReels ? item.path === '/shorts' : item.path === '/app'
                ? isHomePath(location.pathname)
                : item.path === '/app/profile'
                  ? isOwnProfilePath(location.pathname)
                  : item.path === LIVE_CHAT_PATH
                    ? inPublicChat
                    : item.label === 'Messages'
                      ? (location.pathname.startsWith(item.path) || location.pathname === '/chat') && !inPublicChat
                      : activePath.startsWith(item.path);
              const badge = item.label === 'Messages'
                ? messagesUnread
                : item.label === 'Notifications'
                  ? totalNotifUnread
                  : item.path === LIVE_CHAT_PATH
                    ? publicChatUnread
                    : 0;
              const glyphClass = cn(
                'w-5 h-5 md:w-6 md:h-6 transition-[filter] duration-200',
                isActive
                  ? 'drop-shadow-[0_0_12px_rgba(255,255,255,0.9)]'
                  : 'hover:drop-shadow-[0_0_10px_rgba(255,255,255,0.7)]'
              );
              return (
                <NavLink
                  key={id}
                  {...drag}
                  to={item.path}
                  data-nav-active={isActive || undefined}
                  // State as well as the query: a second tap after leaving the
                  // room has the same URL, and only fresh state reopens it.
                  state={item.path === LIVE_CHAT_PATH ? { openPublicChat: true } : undefined}
                  onClick={(e) => { popNavGlyph(e.currentTarget); handleProtectedNavClick(e, item.path, item.requiresAuth); }}
                  onFocus={limitArt && index >= VISIBLE_BAR_SLOTS ? drawAll : undefined}
                  onTouchStart={() => preloadRoute(item.path)}
                  onPointerEnter={() => preloadRoute(item.path)}
                  aria-label={item.label === 'Explore' ? t('nav.explore') : navLabel(item.label)}
                  className={cn(
                    'relative flex items-center justify-center h-12 md:h-14 flex-shrink-0 rounded-xl transition-colors duration-200 text-white',
                    // The lifted fill sits inside the slot with the bar's own inset,
                    // so the bar's edge never cuts it off.
                    "before:pointer-events-none before:absolute before:inset-x-1.5 before:inset-y-1 before:rounded-[14px] before:bg-transparent before:transition-[background-color,box-shadow] before:duration-[250ms] before:ease-[cubic-bezier(0.22,1,0.36,1)] before:content-['']",
                    barDraggingId === id && 'before:bg-white/15 before:shadow-[0_6px_16px_rgba(0,0,0,0.35)]'
                  )}
                  style={{ ...drag.style, width: '20%', scrollSnapAlign: (media || fives) && index % 5 === 0 ? 'start' : undefined, scrollSnapStop: fives ? 'always' : undefined }}
                >
                  {(!limitArt || index < VISIBLE_BAR_SLOTS * 2 || badge > 0) && (
                  <div data-nav-glyph data-own-avatar={media && isAuthenticated && id === PROFILE_ID ? 'profile-tab' : undefined} className="relative w-5 h-5 md:w-6 md:h-6">
                    {item.label === 'Home' && isHomeRefreshing ? (
                      <Loader2 className="w-5 h-5 md:w-6 md:h-6 animate-spin drop-shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
                    ) : media ? (
                      <item.icon className={index < 5 ? "size-[23px]" : "size-[22px]"} />
                    ) : item.label === 'Messages' ? (
                      <MessagesNavGlyph unread={messagesUnread} data-messages-nav-glyph className={glyphClass} />
                    ) : item.themedIcon ? (
                      <ThemedIcon icon={item.themedIcon} alt="" className={cn(glyphClass, 'object-contain')} />
                    ) : xmas && item.label === 'Home' ? (
                      <LazyXmasHomeIcon data-home-nav-glyph className={glyphClass} fallback={<item.icon data-home-nav-glyph className={glyphClass} />} />
                    ) : (
                      <item.icon
                        data-home-nav-glyph={item.label === 'Home' || undefined}
                        data-messages-nav-glyph={item.label === 'Messages' || undefined}
                        className={glyphClass}
                      />
                    )}
                    {badge > 0 && (media || item.label !== 'Messages') && (
                      <span data-unread-chip className={cn("absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-[3px] bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center leading-none whitespace-nowrap")}>
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </div>
                  )}
                  {media && <span className="scroller-label">{navLabel(item.label)}</span>}
                </NavLink>
              );
            })}
          </div>
          {compact && (
            /* The folded bar's one button opens the bar again, right where the
               finger lands. It used to run Home's own tap (scroll to the top,
               a second tap refetching the feed), so the bar only opened once
               that long scroll got going and a second tap reloaded the feed. */
            <button
              type="button"
              aria-label={navLabel('Home')}
              aria-expanded={false}
              data-nav-active
              data-nav-unfold
              onPointerDown={unfoldNavBar}
              onClick={revealNavChrome}
              className="absolute inset-y-0 left-0 flex w-12 md:w-14 touch-manipulation items-center justify-center text-white motion-safe:animate-in motion-safe:fade-in duration-300 active:scale-90 motion-safe:transition-transform"
            >
              {xmas ? (
                <LazyXmasHomeIcon data-home-nav-glyph className="w-5 h-5 md:w-6 md:h-6 drop-shadow-[0_0_12px_rgba(255,255,255,0.9)]" fallback={<Home data-home-nav-glyph className="w-5 h-5 md:w-6 md:h-6 drop-shadow-[0_0_12px_rgba(255,255,255,0.9)]" />} />
              ) : <Home data-home-nav-glyph className="w-5 h-5 md:w-6 md:h-6 drop-shadow-[0_0_12px_rgba(255,255,255,0.9)]" />}
            </button>
          )}
          {hasStageChip && <StageNavChip />}
          {xmas && <LazyXmasPillDecor size="16" />}
        </nav>
      </div>

      {!media && navColour === 'badge' && <Suspense fallback={null}><NavBadgeTint /></Suspense>}
      {postModalMounted && (
        <Suspense fallback={<ComposerOnItsWay />}>
          <PostModal isOpen={isPostModalOpen} onClose={() => setIsPostModalOpen(false)} initialLiveMode={postLiveMode} initialCategory={community} />
        </Suspense>
      )}
      <AuthPrompt isOpen={showAuthPrompt} onClose={() => setShowAuthPrompt(false)} />
    </>
  );
}
