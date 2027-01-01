import type { TFunction } from 'i18next';
import type { HandName, PokerGame } from '@/lib/poker/cards';
import type { PokerSeatView, PokerSticker } from '@/lib/api/dehub/poker';
import { formatCount } from '@/lib/format-count';

/** Chips to bet with are exact; from a million up they read short. */
export const chips = (n: number) => (n >= 1_000_000 ? formatCount(n) : n.toLocaleString('en-US'));

export const gameName = (t: TFunction, game: PokerGame) =>
  game === 'omaha' ? t('games.poker.omaha', { defaultValue: 'Omaha' }) : t('games.poker.holdem', { defaultValue: "Hold'em" });
export const blindsText = (small: number, big: number) => `${chips(small)} / ${chips(big)}`;

export const STICKERS: PokerSticker[] = ['won', 'bust', 'takeThat', 'bigMoney'];
export const stickerText = (t: TFunction, id: string) => ({
  won: t('games.poker.sticker.won', { defaultValue: 'I won' }),
  bust: t('games.poker.sticker.bust', { defaultValue: 'Oh, bust' }),
  takeThat: t('games.poker.sticker.takeThat', { defaultValue: 'Take that' }),
  bigMoney: t('games.poker.sticker.bigMoney', { defaultValue: 'Big money' }),
})[id as PokerSticker] ?? '';

/** A moving emoji with each, from the set the chat reactions use. */
export const STICKER_EMOJI: Record<PokerSticker, string> = { won: '🏆', bust: '💀', takeThat: '💥', bigMoney: '💸' };

export const handText = (t: TFunction, name: HandName) => ({
  high: t('games.poker.hand.high', { defaultValue: 'High card' }),
  pair: t('games.poker.hand.pair', { defaultValue: 'Pair' }),
  twoPair: t('games.poker.hand.twoPair', { defaultValue: 'Two pair' }),
  trips: t('games.poker.hand.trips', { defaultValue: 'Three of a kind' }),
  straight: t('games.poker.hand.straight', { defaultValue: 'Straight' }),
  flush: t('games.poker.hand.flush', { defaultValue: 'Flush' }),
  fullHouse: t('games.poker.hand.fullHouse', { defaultValue: 'Full house' }),
  quads: t('games.poker.hand.quads', { defaultValue: 'Four of a kind' }),
  straightFlush: t('games.poker.hand.straightFlush', { defaultValue: 'Straight flush' }),
  royal: t('games.poker.hand.royal', { defaultValue: 'Royal flush' }),
})[name];

/** What stands under a player's name: what they just did, or their chips. */
export function seatLine(t: TFunction, seat: PokerSeatView, stack: number): string {
  if (seat.place) return t('games.poker.place', { defaultValue: 'Place {{n}}', n: seat.place });
  if (seat.folded) return t('games.poker.folded', { defaultValue: 'Folded' });
  if (seat.allIn && !stack) return t('games.poker.allIn', { defaultValue: 'All in' });
  if (seat.away) return t('games.poker.away', { defaultValue: 'Away' });
  return chips(stack);
}
