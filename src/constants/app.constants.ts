import { translateCopy as _translateCopy } from '@/i18n/copy';
import FileText from "@/components/ui/cut-icons/blog";
import FileTextIcon from "@/components/ui/cut-icons/blog";
import Film from "@/components/ui/cut-icons/editor";
import Zap from "@/components/ui/cut-icons/superpowers";
import AtSign from "@/components/ui/cut-icons/usernames";
import Tv from "@/components/ui/cut-icons/live-tv";
import Music2 from "@/components/ui/cut-icons/music";
import ArrowDownToLine from "@/components/ui/cut-icons/converter";
import FolderInput from "@/components/ui/cut-icons/migrate";
import Blog from "@/components/ui/cut-icons/blog";
import Target from "@/components/ui/cut-icons/target";
import Shorts from "@/components/ui/cut-icons/shorts";
import Quote from "@/components/ui/cut-icons/quote";
import Handshake from "@/components/ui/cut-icons/affiliate";

import Blocks from "@/components/ui/cut-icons/apps";
import Store from "@/components/ui/cut-icons/store";
import Trophy from "@/components/ui/cut-icons/leaderboard";
import Image from "@/components/ui/cut-icons/images";
import Video from "@/components/ui/cut-icons/video";
import Radio from "@/components/ui/cut-icons/live";
import Users from "@/components/ui/cut-icons/communities";
import CalendarDays from "@/components/ui/cut-icons/events";
import LayoutDashboard from "@/components/ui/cut-icons/command";
import Sparkles from "@/components/ui/cut-icons/assistant";
import Wallet from "@/components/ui/cut-icons/wallet";
import BookOpen from "@/components/ui/cut-icons/docs";
import Lightbulb from "@/components/ui/cut-icons/feature-requests";
import Briefcase from "@/components/ui/cut-icons/bounties";
import Vote from "@/components/ui/cut-icons/governance";
import Landmark from "@/components/ui/cut-icons/dao";
import Vault from "@/components/ui/cut-icons/staking";
import Map from "@/components/ui/cut-icons/guide";
import BarChart3 from "@/components/ui/cut-icons/stats";
import Gamepad2 from "@/components/ui/cut-icons/arcade";
import { Gavel, Folder, Gift, BookOpen as BooksIcon } from "lucide-react";
import MarketBasket from "@/components/ui/cut-icons/market";
import Megaphone from "@/components/ui/cut-icons/advertising";

import Home from "@/components/ui/cut-icons/home";
import Search from "@/components/ui/cut-icons/search";
import Bell from "@/components/ui/cut-icons/alerts";
import MessageSquare from "@/components/ui/cut-icons/messages";
import MessageEnvelope from "@/components/ui/cut-icons/message-envelope";
import Bookmark from "@/components/ui/cut-icons/save";
import Settings from "@/components/ui/cut-icons/settings-cog";
import Creator from "@/components/ui/cut-icons/creator";
import Packs from "@/components/ui/cut-icons/packs";
import User from "@/components/ui/cut-icons/profile";
import Play from "@/components/ui/cut-icons/play";
import Mic from "@/components/ui/cut-icons/mic";

import type { NavItem, User as UserType, SearchTab } from '@/types/app.types';

// Order here is the order the MOBILE menu renders in, top to bottom. The
// desktop rail lifts Home out and prepends it itself (DesktopSidebar), which
// is why Home used to sit last in this list — harmless on desktop, but it put
// the app's most-used destination at the bottom of a 28-item mobile sheet.
export const NAV_ITEMS: NavItem[] = [
  { icon: Home, label: 'Home', path: '/app' },
  { icon: User, label: 'Profile', path: '/app/profile' },
  { icon: Search, label: 'Explore', path: '/app/explore' },
  { icon: Bell, label: 'Notifications', path: '/app/notifications' },
  { icon: MessageEnvelope, label: 'Messages', path: '/app/messages' },
  { icon: Gamepad2, label: 'Arcade', path: '/arcade' },
  { icon: Users, label: 'Friends', path: '/app/friends' },
  { icon: Users, label: 'Communities', path: '/app/communities' },
  { icon: Sparkles, label: 'Assistant', path: '/app/assistant' },
  { icon: Settings, label: 'Settings', path: '/app/settings' },
  { icon: Film, label: 'Editor', path: '/editor' },
  { icon: Creator, label: 'Creator', path: '/creator' },
  { icon: Bookmark, label: 'Bookmarks', path: '/app/bookmarks' },
  // Personal drive: any file, folders, share links (pages/app/MyFilesPage).
  { icon: Folder, label: 'My Files', path: '/app/files', themedIcon: 'files' },
  // Books and serials: shelf, reader, publishing (pages/app/BooksPage).
  { icon: BooksIcon, label: 'Books', path: '/app/books', themedIcon: 'books' },
  { icon: LayoutDashboard, label: 'Command', path: '/app/command-centre' },
  { icon: Wallet, label: 'Wallet', path: '/app/wallet' },
  { icon: CalendarDays, label: 'Events', path: '/app/events' },
  { icon: Mic, label: 'Stages', path: '/stages' },
  { icon: Trophy, label: 'Leaderboard', path: '/app/leaderboard' },
  { icon: Lightbulb, label: 'Feature Requests', path: '/build' },
  { icon: MessageSquare, label: 'Feedback', path: '/feedback' },
  // Your week of views, likes and tips (Money > Earnings).
  { icon: BarChart3, label: 'Earnings', path: '/app/earnings' },
  // Activity has no row of its own: it is the Market's Activity tab, and
  // /app/activity redirects there.
  { icon: Vault, label: 'Staking', path: '/app/stake' },
  // Directly under Staking, because it is what staking buys. Without an entry
  // here a holder who has already staked has no route to the page at all.
  { icon: Zap, label: 'SuperPowers', path: '/app/superpowers' },
  { icon: Vote, label: 'Governance', path: '/governance' },
  // Decentralized Moderation: community downvotes, bans and ban appeals.
  { icon: Gavel, label: 'Moderation', path: '/moderation' },
  // The Christmas Jackpot: 1,000 token entry, one winner (pages/app/JackpotPage).
  { icon: Gift, label: 'Christmas Jackpot', path: '/christmasjackpot', themedIcon: 'jackpot' },
  { icon: Landmark, label: 'DAO', path: '/dao' },
  { icon: Target, label: 'Bounties', path: '/work' },
  { icon: Handshake, label: 'Affiliate', path: '/affiliate' },
  { icon: Briefcase, label: 'Careers', path: '/app/jobs' },
  { icon: Store, label: 'Stores', path: '/app/stores' },
  // The one market row: NFTs & Fractions. The old separate Market row
  // (/app/fractions, id fractions.title) folded into it; saved layouts that
  // still name it map here through lib/nav-order RETIRED_NAV_IDS. NFTs is
  // the page's default tab, and a bare path keeps link cards and the active
  // check working; /app/fractions opens the same page.
  { icon: MarketBasket, label: 'NFT Market', path: '/fractions' },
  { icon: AtSign, label: 'Usernames', path: '/usernames' },
  { icon: Users, label: 'Accounts', path: '/accounts' },
  { icon: Megaphone, label: 'Advertise on Riftn', path: '/advertise' },
  { icon: Megaphone, label: 'Advertising', path: '/app/ads' },
  { icon: Tv, label: 'Live TV', path: '/tv' },
  // Music videos, tracks and radio stations, next to Live TV.
  { icon: Music2, label: 'Music', path: '/music' },
  { icon: Blocks, label: 'Apps', path: '/apps' },
  { icon: ArrowDownToLine, label: 'Converter', path: '/converter' },
  // The converter's batch twin: one link there, a whole channel here.
  { icon: FolderInput, label: 'Migrate', path: '/migrate-youtube' },
  { icon: Packs, label: 'Packs', path: '/packs' },
  { icon: BarChart3, label: 'Compare Riftn', path: '/compare' },
  { icon: Map, label: 'Guide', path: '/guide' },
  { icon: BarChart3, label: 'Stats', path: '/stats' },
  { icon: BookOpen, label: 'Docs', path: '/docs' },
  { icon: Blog, label: 'Blog', path: '/docs/blog' },
];

/**
 * The only paths reachable in Kids Mode.
 *
 * An allowlist, not a denylist. App.tsx carries more than ninety routes and
 * grows most weeks; a list of what is forbidden is wrong the day somebody adds
 * the ninety-first, and wrong in the direction that matters. So this names what
 * is open and everything else redirects.
 *
 * Matching is by prefix, so `/post` covers `/post/123` and `/post/123/info`.
 * Keep the entries specific enough that a prefix cannot swallow a sibling —
 * `/app` would match the entire product, which is why Home is `/app` exactly
 * and every other app route is listed with its own segment.
 *
 * What is deliberately absent, and why:
 *
 *  - Messages, communities, chat, stages, live — direct contact with adults,
 *    none of it rated, none of it filterable.
 *  - Explore, search-by-people, profiles, notifications — doors to everything
 *    an account ever posted.
 *  - Wallet, staking, stores, fractions, bounties, DAO, buy — a child does not
 *    spend the parent's wallet.
 *  - Arcade — third-party content in an opaque-origin iframe.
 *  - Upload, creator tools — no posting from a Kids Mode session.
 *  - The assistant — it answers with text nobody rated.
 *
 * Settings stays open because it is the way out; the page hides everything on
 * it except the PIN pad.
 */
export const KIDS_MODE_PATHS: readonly string[] = [
  '/app', // Home. Exact — see the note above about prefixes.
  '/app/settings',
  '/post',
  '/posts',
  '/video',
  '/newpost',
];

/** Whether a path is reachable in Kids Mode. */
export function isKidsModePath(pathname: string): boolean {
  return KIDS_MODE_PATHS.some(allowed => pathname === allowed || pathname.startsWith(`${allowed}/`));
}

// Match the visible Cut artwork to Shorts without changing the tab layout.
// Keep these optical scales in sync with mobile's FeedNavBar.
export const FEED_TAB_ICON_SCALE: Record<string, number> = {
  home: 1.15,
  shorts: 1,
  images: 1.16,
  videos: 1.08,
  music: 1.09,
  live: 1,
  settings: 1.18,
};

// Quote marks sit short and wide, so an even scale big enough to reach the
// row's height would make them the widest glyph. Stretch them taller instead.
// Keep in sync with mobile's FEED_NAV_ICON_STRETCH.
const FEED_TAB_ICON_STRETCH: Record<string, readonly [number, number]> = {
  text: [1.22, 1.49],
};

/** CSS transform that sizes a home-tab glyph to match its neighbours. */
export function feedTabIconTransform(tab: string): string {
  const stretch = FEED_TAB_ICON_STRETCH[tab];
  return stretch ? `scale(${stretch[0]}, ${stretch[1]})` : `scale(${FEED_TAB_ICON_SCALE[tab] ?? 1})`;
}

export const FEED_TABS: SearchTab[] = [
  { icon: Home, get label() { return _translateCopy("copy.3a78695388b3", { defaultValue: "Home" }); }, value: 'home' },
  { icon: Shorts, get label() { return _translateCopy("copy.3c784a16cf27", { defaultValue: "Shorts" }); }, value: 'shorts' },
  { icon: Image, get label() { return _translateCopy("copy.be7e2f201293", { defaultValue: "Images" }); }, value: 'images' },
  { icon: Video, get label() { return _translateCopy("copy.c9a9639463c2", { defaultValue: "Videos" }); }, value: 'videos' },
  { icon: Mic, get label() { return _translateCopy("copy.6eb00b4b2614", { defaultValue: "Music" }); }, value: 'music' },
  { icon: Radio, get label() { return _translateCopy("copy.b64ac05f17e6", { defaultValue: "Live" }); }, value: 'live' },
];

/**
 * Phones swap the Videos tab for this one: the Shorts tab already holds wide
 * videos there, so the slot goes to text-only posts.
 */
export const TEXT_FEED_TAB: SearchTab = {
  icon: Quote, get label() { return _translateCopy("textFeed.tab", { defaultValue: "Text" }); }, value: 'text',
};

/** The home tab row: phones show Text where wider screens show Videos. */
export function feedTabsFor(isPhone: boolean, shortsEnabled: boolean, immersive = false): SearchTab[] {
  const tabs = shortsEnabled ? FEED_TABS : FEED_TABS.filter(t => t.value !== 'shorts');
  if (immersive) return [...tabs, TEXT_FEED_TAB];
  return isPhone ? tabs.map(t => (t.value === 'videos' ? TEXT_FEED_TAB : t)) : tabs;
}

export const EXPLORE_TABS: SearchTab[] = [
  { icon: Search, get label() { return _translateCopy("copy.a52ace420f21", { defaultValue: "All" }); }, value: 'all' },
  { icon: Users, get label() { return _translateCopy("copy.7db20897053b", { defaultValue: "People" }); }, value: 'people' },
  { icon: FileTextIcon, get label() { return _translateCopy("copy.a80811cf6889", { defaultValue: "Posts" }); }, value: 'posts' },
  { icon: Image, get label() { return _translateCopy("copy.be7e2f201293", { defaultValue: "Images" }); }, value: 'images' },
  { icon: Video, get label() { return _translateCopy("copy.c9a9639463c2", { defaultValue: "Videos" }); }, value: 'videos' },
  { icon: Play, get label() { return _translateCopy("copy.6eb00b4b2614", { defaultValue: "Music" }); }, value: 'music' },
  { icon: Radio, get label() { return _translateCopy("copy.b64ac05f17e6", { defaultValue: "Live" }); }, value: 'live' },
];

export const SUGGESTED_USERS: UserType[] = [
  { id: '1', name: 'React Team', handle: '@reactjs', verified: false },
  { id: '2', name: 'TypeScript', handle: '@typescript', verified: false },
  { id: '3', name: 'Tailwind CSS', handle: '@tailwindcss', verified: false },
  { id: '4', name: 'Vite.js', handle: '@vitejs', verified: false },
  { id: '5', name: 'Web3 Builder', handle: '@web3builder', verified: false },
];

// ============================================
// GLASS MORPHISM STYLES - UNIVERSAL RULE
// ============================================
// ALL popovers, dropdowns, sheets, drawers, menus, and overlays
// MUST use these styles for consistency. NO EXCEPTIONS.
// ============================================

export const GLASS_STYLES = {
  // For Popovers, Dropdowns, Menus - floating elements
  popover: "bg-black/40 backdrop-blur-2xl border border-white/10",
  
  // For Drawers, Sheets - bottom/side panels
  drawer: "bg-black/40 backdrop-blur-2xl border-t border-white/10",
  sheet: "bg-black/40 backdrop-blur-2xl border-l border-white/10",
  
  // For Dialogs, Modals - centered overlays  
  dialog: "bg-black/40 backdrop-blur-2xl border border-white/10",
  
  // For Cards with glass effect
  card: "bg-white/5 backdrop-blur-xl border border-white/10",
} as const;

// ============================================
// /work — admin arbiters
// ============================================
// Wallet addresses (lowercased) that can resolve disputes via /work/disputes or /app/work/disputes.
// Must match the `feeRecipient` / `owner` of the deployed DeHubWork contract.
export const WORK_ADMIN_ARBITERS: string[] = [
  '0x9324840523a5d17dd12a2f11a9472e5a199c1937',
];

export function isWorkAdmin(addr?: string | null): boolean {
  if (!addr) return false;
  return WORK_ADMIN_ARBITERS.includes(addr.toLowerCase());
}
