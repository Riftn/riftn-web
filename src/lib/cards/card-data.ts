/**
 * Fraction trading cards as the API returns them. Reading them needs no
 * wallet code, so it lives apart from the trades (./cards.ts): a profile
 * counts someone's cards before anyone thinks of trading one.
 */
import { apiCall } from '@/lib/api/dehub/core';
import type { OrderComponents } from '@/lib/market/seaport';

export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface CardPerson {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
}

export interface TradingCardData {
  tokenId: string;
  chainId: number;
  balance: number;
  title: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  postType: string | null;
  creator: CardPerson;
  isCreator: boolean;
  supply: number;
  /** Fractions of the post out in the world (supply minus the creator's). */
  out: number;
  rarity: CardRarity | null;
}

export interface CardSetData {
  creator: CardPerson;
  chainId: number;
  size: number;
  held: number;
  complete: boolean;
  tokenIds: string[];
  missing: { tokenId: string; title: string | null; imageUrl: string | null; imageUrls: string[]; postType: string | null }[];
}

export interface CardBadge {
  creator: CardPerson;
  chainId: number;
  size: number;
  earnedAt: string;
}

export interface CardBinder {
  address: string;
  cards: TradingCardData[];
  sets: CardSetData[];
  badges: CardBadge[];
}

export interface TradeCard {
  tokenId: string;
  amount: number;
  title: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  postType: string | null;
  creator: CardPerson | null;
  gone: boolean;
}

export interface CardTrade {
  orderHash: string;
  chainId: number;
  direction: 'in' | 'out';
  status: 'open' | 'done' | 'declined' | 'cancelled' | 'expired';
  from: CardPerson;
  to: CardPerson;
  /** What the sender gives (the receiver gets it). */
  give: TradeCard;
  /** What the sender asks for (the receiver gives it). */
  get: TradeCard;
  endTime: string;
  createdAt: string;
  fillTxHash: string | null;
  components?: OrderComponents;
  signature?: string;
}

export const fetchCardBinder = (address: string) => apiCall<CardBinder>(`/api/cards/${address.toLowerCase()}`);

/** Just how many cards someone holds, for the profile tab badge. */
export const fetchCardCount = (address: string) => apiCall<{ address: string; count: number }>(`/api/cards/${address.toLowerCase()}/count`);

export const fetchCardTrades = () => apiCall<{ items: CardTrade[] }>('/api/cards/trades', { requiresAuth: true });
