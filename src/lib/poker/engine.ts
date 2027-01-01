/**
 * Riftn Poker, part 3 of 3: one hand, from the blinds to the pot.
 *
 * MIT License. Copyright (c) 2026 Riftn.
 *
 * Texas Hold'em is no limit. Four-card Omaha is pot limit. No cards are
 * burned: with sealed cards nobody can know the next one, so burning would do
 * nothing. Chips are play chips. This file has no clock, no network and no
 * randomness: the deck comes in already dealt out in order (see fair.ts).
 */
import { bestHand, HOLE_CARDS, type HandName, type PokerGame } from './cards';
import type { OpenCard } from './fair';

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'done';
export type Move = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number };

export interface HandSeat {
  /** Dealt into this hand. */
  dealt: boolean;
  stack: number;
  /** Chips in front of the player on this street. */
  bet: number;
  /** Everything put in during this hand. */
  put: number;
  /** Which cards of `deck` are theirs. */
  slots: number[];
  folded: boolean;
  allIn: boolean;
  /** Has answered the last full raise. */
  acted: boolean;
  last: 'fold' | 'check' | 'call' | 'raise' | 'allIn' | 'small' | 'big' | null;
  /** Cards turned over for everyone. */
  shown: boolean;
  won: number;
  best: HandName | null;
}
export interface Hand {
  game: PokerGame;
  small: number;
  big: number;
  dealer: number;
  seats: HandSeat[];
  /** Cards in the order they are dealt. */
  deck: OpenCard[];
  board: number[];
  street: Street;
  turn: number;
  /** The bet to match on this street. */
  toMatch: number;
  /** The smallest full raise on top of it. */
  step: number;
  pots: { amount: number; winners: number[] }[];
}

export class PokerRuleError extends Error {}

const cardsAt = (hand: Hand, slots: number[]) => slots.map(slot => hand.deck[slot].card);
export const holeCards = (hand: Hand, seat: number) => cardsAt(hand, hand.seats[seat].slots);
export const boardCards = (hand: Hand) => cardsAt(hand, hand.board);
export const potOf = (hand: Hand) => hand.seats.reduce((sum, seat) => sum + seat.put, 0);
const live = (seat: HandSeat) => seat.dealt && !seat.folded;

/** The next seat after `from` that passes, going round once. -1 when none does. */
export function after<T>(seats: readonly T[], from: number, ok: (seat: T) => boolean): number {
  for (let i = 1; i <= seats.length; i++) {
    const at = (from + i) % seats.length;
    if (ok(seats[at])) return at;
  }
  return -1;
}

function pay(seat: HandSeat, chips: number) {
  const paid = Math.min(chips, seat.stack);
  seat.stack -= paid;
  seat.bet += paid;
  seat.put += paid;
  if (!seat.stack) seat.allIn = true;
}

export function deal(input: { game: PokerGame; small: number; big: number; dealer: number; stacks: (number | null)[]; deck: OpenCard[] }): Hand {
  const { game, small, big, dealer, deck } = input;
  const seats = input.stacks.map((stack): HandSeat => ({
    dealt: !!stack, stack: stack ?? 0, bet: 0, put: 0, slots: [], folded: false, allIn: false, acted: false, last: null, shown: false, won: 0, best: null,
  }));
  const playing = seats.filter(seat => seat.dealt).length;
  if (playing < 2) throw new PokerRuleError('Two players are needed');
  if (!seats[dealer]?.dealt) throw new PokerRuleError('The dealer has to be playing');
  const hand: Hand = { game, small, big, dealer, seats, deck: [], board: [], street: 'preflop', turn: -1, toMatch: big, step: big, pots: [] };
  let slot = 0;
  for (let round = 0; round < HOLE_CARDS[game]; round++) {
    let at = dealer;
    for (let i = 0; i < playing; i++) {
      at = after(seats, at, seat => seat.dealt);
      seats[at].slots.push(slot++);
    }
  }
  hand.deck = deck.slice(0, slot + 5);
  // With two players the dealer pays the small blind and speaks first.
  const smallAt = playing === 2 ? dealer : after(seats, dealer, seat => seat.dealt);
  const bigAt = after(seats, smallAt, seat => seat.dealt);
  pay(seats[smallAt], small);
  seats[smallAt].last = 'small';
  pay(seats[bigAt], big);
  seats[bigAt].last = 'big';
  hand.turn = bigAt;
  moveOn(hand);
  return hand;
}

export interface Options { canCheck: boolean; call: number; canRaise: boolean; minTo: number; maxTo: number }

/** What the player whose turn it is may do. `minTo` and `maxTo` are totals for this street. */
export function options(hand: Hand): Options | null {
  const seat = hand.seats[hand.turn];
  if (hand.street === 'done' || !seat) return null;
  const owed = Math.max(0, hand.toMatch - seat.bet);
  const all = seat.bet + seat.stack;
  const cap = hand.game === 'omaha' ? hand.toMatch + potOf(hand) + owed : all;
  const maxTo = Math.min(all, cap);
  // Someone already all in cannot answer a raise.
  const others = hand.seats.some(other => other !== seat && live(other) && !other.allIn);
  return {
    canCheck: owed === 0,
    call: Math.min(owed, seat.stack),
    canRaise: !seat.acted && others && all > hand.toMatch,
    minTo: Math.min(maxTo, hand.toMatch + hand.step),
    maxTo,
  };
}

export function play(hand: Hand, at: number, move: Move) {
  const can = options(hand);
  if (!can || hand.turn !== at) throw new PokerRuleError('It is not your turn');
  const seat = hand.seats[at];
  if (move.type === 'fold') {
    seat.folded = true;
    seat.last = 'fold';
  } else if (move.type === 'check') {
    if (!can.canCheck) throw new PokerRuleError('There is a bet to answer');
    seat.last = 'check';
  } else if (move.type === 'call') {
    if (can.canCheck) throw new PokerRuleError('There is nothing to call');
    pay(seat, can.call);
    seat.last = seat.allIn ? 'allIn' : 'call';
  } else {
    const to = Math.floor(Number(move.to));
    if (!can.canRaise) throw new PokerRuleError('You cannot raise now');
    if (!(to >= can.minTo && to <= can.maxTo)) throw new PokerRuleError('That raise is not allowed');
    const more = to - hand.toMatch;
    // An all-in smaller than a full raise does not let the others raise again.
    if (more >= hand.step) {
      hand.step = more;
      for (const other of hand.seats) other.acted = false;
    }
    pay(seat, to - seat.bet);
    hand.toMatch = to;
    seat.last = seat.allIn ? 'allIn' : 'raise';
  }
  seat.acted = true;
  moveOn(hand);
}

const waiting = (hand: Hand) => (seat: HandSeat) => live(seat) && !seat.allIn && (!seat.acted || seat.bet < hand.toMatch);

function moveOn(hand: Hand) {
  const left = hand.seats.filter(live);
  if (left.length === 1) return finish(hand);
  const able = left.filter(seat => !seat.allIn);
  // One player with chips and nothing to answer has nobody to bet against.
  const settled = able.length <= 1 && able.every(seat => seat.bet >= Math.max(...left.map(other => other.bet)));
  const next = settled ? -1 : after(hand.seats, hand.turn, waiting(hand));
  if (next >= 0) {
    hand.turn = next;
    return;
  }
  for (const seat of hand.seats) {
    seat.bet = 0;
    seat.acted = false;
    if (live(seat) && !seat.allIn) seat.last = null;
  }
  hand.toMatch = 0;
  hand.step = hand.big;
  if (hand.street === 'river') return finish(hand);
  const dealt = hand.deck.length - 5;
  const size = hand.board.length ? hand.board.length + 1 : 3;
  hand.board = Array.from({ length: size }, (_, i) => dealt + i);
  hand.street = size === 3 ? 'flop' : size === 4 ? 'turn' : 'river';
  hand.turn = hand.dealer;
  moveOn(hand);
}

function finish(hand: Hand) {
  hand.street = 'done';
  hand.turn = -1;
  hand.toMatch = 0;
  const { seats } = hand;
  // Chips nobody answered go back first: they were never at stake.
  const [top, second] = [...seats].sort((a, b) => b.put - a.put);
  const unanswered = top.put - second.put;
  top.stack += unanswered;
  top.put -= unanswered;
  const left = seats.filter(live);
  const board = boardCards(hand);
  const score = new Map<HandSeat, number>();
  if (left.length > 1) {
    for (const seat of left) {
      const best = bestHand(hand.game, cardsAt(hand, seat.slots), board)!;
      seat.shown = true;
      seat.best = best.name;
      score.set(seat, best.score);
    }
  }
  // One pot for each amount somebody still in the hand has put in.
  const levels = [...new Set(left.map(seat => seat.put))].sort((a, b) => a - b);
  const most = levels[levels.length - 1];
  let below = 0;
  for (const level of levels) {
    const upTo = level === most ? Infinity : level;
    const amount = seats.reduce((sum, seat) => sum + Math.max(0, Math.min(seat.put, upTo) - below), 0);
    const inIt = left.filter(seat => seat.put >= level);
    const highest = Math.max(...inIt.map(seat => score.get(seat) ?? 0));
    const winners = inIt.filter(seat => (score.get(seat) ?? 0) === highest);
    const share = Math.floor(amount / winners.length);
    for (const seat of winners) {
      seat.stack += share;
      seat.won += share;
    }
    // An odd chip goes to the first winner after the dealer.
    let odd = amount - share * winners.length;
    let at = hand.dealer;
    while (odd-- > 0) {
      at = after(seats, at, seat => winners.includes(seat));
      seats[at].stack += 1;
      seats[at].won += 1;
    }
    hand.pots.push({ amount, winners: winners.map(seat => seats.indexOf(seat)) });
    below = level;
  }
  for (const seat of seats) seat.bet = 0;
}
