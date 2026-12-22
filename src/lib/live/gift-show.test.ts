import { describe, expect, it, vi } from 'vitest';
import { GIFT_TIERS } from './gift-tiers';
// The drawing file the site and the app both play.
import { GIFT_KEYS, GIFT_SECONDS, GIFT_STILL_SECONDS, playGift } from '../../../public/gift-show/engine.js';
import { GIFT_SHOW_ENGINE } from './gift-engine';
import giftPage from '../../../public/gift-show/index.html?raw';

describe('gift show', () => {
  it('has an animation for every gift on the ladder', () => {
    for (const tier of GIFT_TIERS) expect(GIFT_SECONDS[tier.key], tier.key).toBeGreaterThan(0);
    expect([...GIFT_KEYS].sort()).toEqual(GIFT_TIERS.map(t => t.key).sort());
  });

  it('keeps every animation short', () => {
    for (const key of GIFT_KEYS) expect(GIFT_SECONDS[key]).toBeLessThanOrEqual(9);
  });

  it('plays the same version of the drawing file on the site and on the page the app loads', () => {
    const version = GIFT_SHOW_ENGINE.split('?')[1];
    expect(version).toMatch(/^v=\d+$/);
    expect(giftPage).toContain(`./engine.js?${version}'`);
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
