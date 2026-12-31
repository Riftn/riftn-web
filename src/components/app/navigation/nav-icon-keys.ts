import type { ThemeIconKey } from '@/components/app/war/WarHudIcon';
import type { NavItem } from '@/types/app.types';

// Rail row → artwork. Rows without a bespoke render borrow the closest one.
export const NAV_ICON_KEYS: Record<string, ThemeIconKey> = {
  Home: 'home', Profile: 'profile', Explore: 'search', Notifications: 'notifications',
  Messages: 'messages', Arcade: 'arcade', PlayCoins: 'wallet', Apps: 'stores', Communities: 'communities', Assistant: 'assistant',
  Settings: 'settings', Stages: 'stages', Bookmarks: 'bookmarks', 'My Files': 'files', Books: 'books', Command: 'command',
  Editor: 'videos', Creator: 'paint',
  Feedback: 'messages', Events: 'events', Leaderboard: 'trophy', 'Feature Requests': 'features', Staking: 'staking',
  SuperPowers: 'superpowers', Earnings: 'buy', Activity: 'live', Governance: 'governance', Moderation: 'moderation', DAO: 'dao', Bounties: 'bounties',
  Careers: 'careers', Stores: 'stores', Fractions: 'market', 'NFT Market': 'nfts', Usernames: 'usernames',
  Accounts: 'accounts', 'Advertise on Riftn': 'ads', Advertising: 'ads', 'Live TV': 'tv', Prompt: 'wand',
  Glossary: 'glossary', 'Compare Riftn': 'glossary', Stats: 'stats', 'Buy Tokens': 'buy',
  Wallet: 'buy', Affiliate: 'subscriptions', 'Import': 'videos',
  Guide: 'pinned', Docs: 'posts', Blog: 'email',
  // Search-only rows (nav-search.ts): only shown once something is typed.
  Videos: 'videos', Shorts: 'videos', Music: 'audio', 'Top 100': 'trophy', 'AI Agents': 'assistant',
  'My Bounties': 'bounties', Premium: 'superpowers', Pricing: 'buy', Creators: 'subscriptions',
  'Connect AI': 'command', Packs: 'images', 'Public Chat': 'messages', Planned: 'events',
  'Live Studio': 'live', Launchpad: 'buy',
};

/** Minimal and Minimal Light: the menu is line icons in one hairline grid (styles/minimal-menu.css). */
export function isLineMenu(themeChoice?: string): boolean {
  return themeChoice === 'minimal' || themeChoice === 'light';
}

/** The glossy artwork for a menu row, or undefined to fall back to its glyph. */
export function menuIconKey(item: NavItem, themeChoice?: string): ThemeIconKey | undefined {
  if (isLineMenu(themeChoice)) return undefined;
  if (item.themedIcon) return item.themedIcon;
  if (themeChoice === 'colourful' && item.label === 'Wallet') return 'wallet';
  return NAV_ICON_KEYS[item.label];
}
