import { expect, describe, it } from 'vitest';
import { createHash, randomBytes } from 'crypto';
import { bestHand, RANKS, score5, SUITS, type PokerGame } from './cards';
import { boardCards, deal, holeCards, options, play, potOf, type Hand } from './engine';
import { checkHand, dealOrder, sealDeck, type OpenCard } from './fair';

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const randomHex = (bytes: number) => randomBytes(bytes).toString('hex');
/** 'As Kh' to card numbers. */
const C = (text: string) => text.split(' ').map(card => RANKS.indexOf(card.slice(0, -1) as never) + 13 * SUITS.indexOf(card.slice(-1) as never));
const asDeck = (cards: number[]): OpenCard[] => cards.map((card, slot) => ({ slot, place: slot, card, secret: '' }));
const start = (stacks: (number | null)[], cards: string, more: { game?: PokerGame; dealer?: number } = {}) =>
  deal({ game: 'holdem', small: 50, big: 100, dealer: 0, stacks, deck: asDeck(C(cards)), ...more });
const total = (hand: Hand) => hand.seats.reduce((sum, seat) => sum + seat.stack, 0);

describe('hands', () => {
  it('ranks every kind above the one before it', () => {
    const rising = [
      'As Kh 9d 5c 3s', '2s 2h 9d 5c 3s', '2s 2h 3d 3c 4s', '2s 2h 2d 5c 3s', 'As 2h 3d 4c 5s', '2s 3h 4d 5c 6s', '10s Jh Qd Kc As',
      '2s 4s 6s 8s 9s', '2s 2h 2d 3c 3s', '2s 2h 2d 2c 3s', 'As 2s 3s 4s 5s', '10s Js Qs Ks As',
    ].map(hand => score5(C(hand)));
    expect([...rising].sort((a, b) => a - b)).toEqual(rising);
    expect(new Set(rising).size).toBe(rising.length);
  });
  it('compares kickers and splits equal hands', () => {
    expect(score5(C('As Ah Kd 5c 3s'))).toBeGreaterThan(score5(C('Ad Ac Qd Jc 9s')));
    expect(score5(C('As Kh 9d 5c 3s'))).toBe(score5(C('Ah Kd 9c 5s 3d')));
  });
  it("uses exactly two own cards in Omaha, any in Hold'em", () => {
    const board = C('2h 5h 9h Jh Ks');
    expect(bestHand('holdem', C('Ah 3s'), board)!.name).toBe('flush');
    expect(bestHand('omaha', C('Ah 3s 4d 6c'), board)!.name).not.toBe('flush');
    expect(bestHand('omaha', C('Ah 3h 4d 6c'), board)!.name).toBe('flush');
    expect(bestHand('omaha', C('As Ad Ac Ah'), C('2h 5d 9c Js Ks'))!.name).toBe('pair');
  });
});

describe('a hand', () => {
  // Seat order for two players, dealer 0: big blind (1) gets the first card.
  const headsUp = '2c As 7d Ah Kd Qd 9s 4h 3h';
  it('lets the dealer speak first heads up and the big blind last', () => {
    const hand = start([1000, 1000], headsUp);
    expect(hand.seats.map(seat => seat.bet)).toEqual([50, 100]);
    expect(hand.turn).toBe(0);
    play(hand, 0, { type: 'call' });
    expect([hand.turn, options(hand)]).toEqual([1, expect.objectContaining({ canCheck: true, canRaise: true, minTo: 200 })]);
    play(hand, 1, { type: 'check' });
    expect([hand.street, hand.turn]).toEqual(['flop', 1]);
  });
  it('plays to a showdown and pays the best hand', () => {
    const hand = start([1000, 1000], headsUp);
    play(hand, 0, { type: 'raise', to: 300 });
    play(hand, 1, { type: 'call' });
    for (let i = 0; i < 3; i++) { play(hand, 1, { type: 'check' }); play(hand, 0, { type: 'check' }); }
    expect(hand.street).toBe('done');
    expect(hand.seats.map(seat => [seat.stack, seat.won, seat.shown])).toEqual([[1300, 600, true], [700, 0, true]]);
  });
  it('gives back what nobody answered, and shows no cards', () => {
    const hand = start([1000, 1000], headsUp);
    play(hand, 0, { type: 'raise', to: 1000 });
    play(hand, 1, { type: 'fold' });
    expect(hand.seats.map(seat => [seat.stack, seat.won, seat.shown])).toEqual([[1100, 200, false], [900, 0, false]]);
  });
  it('makes side pots', () => {
    // Deal order 1 2 0. Seat 1 aces, seat 2 kings, seat 0 queens.
    const hand = start([2000, 300, 1000], 'As Ks Qs Ah Kh Qh 2d 3d 7c 8c 9s');
    play(hand, 0, { type: 'raise', to: 2000 });
    play(hand, 1, { type: 'call' });
    play(hand, 2, { type: 'call' });
    expect(hand.pots).toEqual([{ amount: 900, winners: [1] }, { amount: 1400, winners: [2] }]);
    expect(hand.seats.map(seat => seat.stack)).toEqual([1000, 900, 1400]);
  });
  it('splits a pot and gives the odd chip to the first winner after the dealer', () => {
    // Seat 1 folds its small blind of 25 after seats 0 and 2 go in for 50: pot 125.
    const hand = deal({ game: 'holdem', small: 25, big: 50, dealer: 0, stacks: [50, 500, 50], deck: asDeck(C('2c 3s 3d 7d 4h 4c As Kd Qh Jc 10s')) });
    play(hand, 0, { type: 'call' });
    play(hand, 1, { type: 'fold' });
    expect(hand.pots).toEqual([{ amount: 125, winners: [0, 2] }]);
    expect(hand.seats.map(seat => seat.stack)).toEqual([62, 475, 63]);
  });
  it('does not reopen the raise after a short all-in', () => {
    const hand = start([5000, 5000, 450], 'As Ks Qs Ah Kh Qh 2d 3d 7c 8c 9s');
    play(hand, 0, { type: 'raise', to: 300 });
    play(hand, 1, { type: 'call' });
    play(hand, 2, { type: 'raise', to: 450 });
    expect(options(hand)).toEqual(expect.objectContaining({ call: 150, canRaise: false }));
    expect(() => play(hand, 0, { type: 'raise', to: 900 })).toThrow();
  });
  it('limits an Omaha raise to the pot', () => {
    const hand = start([5000, 5000], '2c As 7d Ah Kd Qd 9s 4h 3h 5c 6c 8d 9d', { game: 'omaha' });
    expect(options(hand)).toEqual(expect.objectContaining({ minTo: 200, maxTo: 300 }));
    expect(holeCards(hand, 0)).toHaveLength(4);
  });
  it('refuses moves out of turn, short raises and checking a bet', () => {
    const hand = start([1000, 1000], headsUp);
    expect(() => play(hand, 1, { type: 'fold' })).toThrow('turn');
    expect(() => play(hand, 0, { type: 'check' })).toThrow();
    for (const to of [150, 1001, NaN, -5, Infinity]) expect(() => play(hand, 0, { type: 'raise', to })).toThrow();
  });
  it('runs a short blind out to the end', () => {
    const hand = start([1000, 30], headsUp);
    expect(hand.street).toBe('done');
    expect(total(hand)).toBe(1030);
    expect(hand.seats[0].stack).toBe(1030);
  });
  it('never loses or makes a chip, and always ends, over thousands of random hands', () => {
    for (let round = 0; round < 1000; round++) {
      const game: PokerGame = round % 2 ? 'omaha' : 'holdem';
      const stacks = Array.from({ length: 6 }, () => (Math.random() < 0.25 ? null : 1 + Math.floor(Math.random() * 3000)));
      const seated = stacks.flatMap((stack, i) => (stack ? [i] : []));
      if (seated.length < 2) continue;
      const cards = dealOrder(sha256, String(round), []);
      const hand = deal({ game, small: 25, big: 50, dealer: seated[round % seated.length], stacks, deck: asDeck(cards) });
      const before = stacks.reduce<number>((sum, stack) => sum + (stack ?? 0), 0);
      let moves = 0;
      while (hand.street !== 'done') {
        expect(++moves).toBeLessThan(200);
        const can = options(hand)!, roll = Math.random();
        expect(total(hand) + potOf(hand)).toBe(before);
        if (roll < 0.15) play(hand, hand.turn, { type: 'fold' });
        else if (roll < 0.45 && can.canRaise) play(hand, hand.turn, { type: 'raise', to: Math.random() < 0.3 ? can.maxTo : can.minTo });
        else play(hand, hand.turn, { type: can.canCheck ? 'check' : 'call' });
      }
      expect(total(hand)).toBe(before);
      expect(hand.pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(potOf(hand));
    }
  });
});

describe('the sealed shuffle', () => {
  const numbers = [{ seat: 3, number: randomHex(16) }, { seat: 0, number: randomHex(16) }];
  const sealed = sealDeck(sha256, randomHex);
  const order = dealOrder(sha256, sealed.root, numbers);
  const open = [0, 1, 5].map(slot => ({ slot, place: order[slot], card: sealed.cards[order[slot]], secret: sealed.secrets[order[slot]] }));
  const proof = { root: sealed.root, seals: sealed.seals, numbers, open };

  it('holds 52 different cards in both steps', () => {
    expect(new Set(sealed.cards).size).toBe(52);
    expect(new Set(order).size).toBe(52);
  });
  it('checks out for an honest hand, whatever order the numbers came in', () => {
    const fine = { sealed: true, dealt: true, cards: true, seen: true, mine: true };
    expect(checkHand(sha256, proof, { root: sealed.root, number: numbers[0].number })).toEqual(fine);
    expect(checkHand(sha256, { ...proof, numbers: [...numbers].reverse() }, { root: sealed.root, number: numbers[0].number })).toEqual(fine);
  });
  it('catches a swapped card, a steered card, a changed deck and a dropped number', () => {
    const swapped = open.map((card, i) => (i ? card : { ...card, card: (card.card + 1) % 52 }));
    expect(checkHand(sha256, { ...proof, open: swapped }).cards).toBe(false);
    expect(checkHand(sha256, { ...proof, open: [{ ...open[0], place: order[9] }] }).dealt).toBe(false);
    expect(checkHand(sha256, { ...proof, seals: [...sealed.seals].reverse() }).sealed).toBe(false);
    expect(checkHand(sha256, proof, { root: 'other', number: 'gone' })).toEqual(expect.objectContaining({ seen: false, mine: false }));
  });
  it('gives every card the same chance of coming first', () => {
    const seen = new Array(52).fill(0), rounds = 20_800;
    for (let i = 0; i < rounds; i++) seen[dealOrder(sha256, `r${i}`, numbers)[0]]++;
    const spread = seen.reduce((sum, n) => sum + (n - rounds / 52) ** 2 / (rounds / 52), 0);
    // Chi squared, 51 degrees of freedom: above 100 happens once in 25,000 for a fair one. The seeds are fixed bar the numbers.
    expect(spread).toBeLessThan(110);
  });
  it('shows the cards on the table to nobody before they are dealt', () => {
    const hand = start([1000, 1000], '2c As 7d Ah Kd Qd 9s 4h 3h');
    expect(boardCards(hand)).toEqual([]);
  });
});
