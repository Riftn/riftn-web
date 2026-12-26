import { describe, expect, it, vi } from 'vitest';
import { GIFT_TIERS } from './gift-tiers';
// The drawing file the site and the app both play.
import { GIFT_KEYS, GIFT_SECONDS, GIFT_STILL_SECONDS, playGift } from '../../../public/gift-show/engine.js';
import { SMALL_KEYS, SMALL_SECONDS, drawSmall, flySmall, perspective, smallPlace } from '../../../public/gift-show/small.js';
import { GIFT_SHOW_ENGINE } from './gift-engine';
import engineSource from '../../../public/gift-show/engine.js?raw';
import giftPage from '../../../public/gift-show/index.html?raw';

describe('gift show', () => {
  it('has an animation for every gift on the ladder', () => {
    for (const tier of GIFT_TIERS) expect(GIFT_SECONDS[tier.key], tier.key).toBeGreaterThan(0);
    expect([...GIFT_KEYS].sort()).toEqual(GIFT_TIERS.map(t => t.key).sort());
  });

  it('plays the small gifts for as long as the ladder says', () => {
    const small = GIFT_TIERS.filter(t => t.small);
    expect([...SMALL_KEYS].sort()).toEqual(small.map(t => t.key).sort());
    for (const tier of small) expect(SMALL_SECONDS[tier.key] * 1000, tier.key).toBeCloseTo(tier.durationMs, 0);
  });

  it('sends a small gift up from the heart button and keeps it on the picture', () => {
    const phone = smallPlace(390, 844, { x: 360, y: 640 });
    expect(phone.from.y).toBe(640);
    expect(phone.from.x + phone.size / 2).toBeLessThanOrEqual(390);
    expect(phone.from.y - phone.rise).toBeGreaterThan(phone.size / 2);
    // The button is in the row under a feed card: it comes up over the picture's foot.
    const card = smallPlace(390, 220, { x: 40, y: 250 });
    expect(card.from.y).toBeLessThan(250);
    expect(card.from.y - card.rise).toBeGreaterThan(card.size / 2);
    expect(card.from.x).toBeGreaterThanOrEqual(card.size / 2);
  });

  it('keeps the icon plane at actual size and bounds near and far trail pieces', () => {
    expect(perspective(0)).toBe(1);
    expect(perspective(-1)).toBeCloseTo(0.8);
    expect(perspective(1)).toBeCloseTo(4 / 3);
    for (const z of [-1, -.5, 0, .5]) expect(perspective(z)).toBeLessThan(perspective(z + .5));
  });

  it('keeps the heart timing and still option after the small flights', () => {
    expect(GIFT_SECONDS.heart).toBe(3.9);
    const canvas = { getContext: () => ({ setTransform() {}, clearRect() {} }), style: {}, width: 300, height: 150 } as unknown as HTMLCanvasElement;
    const still = playGift(canvas, 'heart', { calm: true });
    expect(still.seconds).toBe(GIFT_STILL_SECONDS);
    still.stop();
  });

  it('gives up quietly on a gift it cannot draw', () => {
    expect(flySmall({} as HTMLCanvasElement, 'rose').seconds).toBe(0);
    expect(flySmall({ getContext: () => ({}) } as unknown as HTMLCanvasElement, 'heart').seconds).toBe(0);
    expect(() => drawSmall({} as CanvasRenderingContext2D, 'nothing', 1, { from: { x: 0, y: 0 }, rise: 1, size: 1 })).not.toThrow();
  });

  it('keeps every animation short', () => {
    for (const key of GIFT_KEYS) expect(GIFT_SECONDS[key]).toBeLessThanOrEqual(9);
  });

  it('plays the same version of the drawing file on the site and on the page the app loads', () => {
    const version = GIFT_SHOW_ENGINE.split('?')[1];
    expect(version).toMatch(/^v=\d+$/);
    expect(giftPage).toContain(`./engine.js?${version}'`);
    // One copy of the small gifts, too: the page and the drawing file ask for the same address.
    const small = giftPage.match(/small\.js\?v=\d+/)?.[0];
    expect(small).toBeTruthy();
    expect(engineSource).toContain(`./${small}`);
  });

  it('plays every gift in full unless a still picture is asked for', () => {
    const canvas = { getContext: () => ({ setTransform() {}, clearRect() {} }), style: {}, width: 300, height: 150 } as unknown as HTMLCanvasElement;
    const calm = playGift(canvas, 'ultimate', { calm: true });
    expect(calm.seconds).toBe(GIFT_STILL_SECONDS);
    expect(calm.seconds).toBeLessThan(GIFT_SECONDS.ultimate);
    calm.stop();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const full = playGift(canvas, 'ultimate', {});
    expect(full.seconds).toBe(GIFT_SECONDS.ultimate);
    full.stop();
    vi.unstubAllGlobals();
    expect(playGift(canvas, 'nothing', {}).seconds).toBe(0);
  });
});
