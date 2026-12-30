import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { GIFT_TIERS } from '@/lib/live/gift-tiers';
import { giftPicture as enginePicture, landsAfter } from '../../public/gift-show/small.js';

const engine = { flyInto: vi.fn() };
vi.mock('@/lib/live/gift-engine', () => ({ loadGiftEngine: () => Promise.resolve(engine) }));

import { canFlyToPost, flyGiftToPost, giftPicture, storyGem, useGiftInAir, usePostGift, wearPostGift } from '@/lib/post-gift';
import { TipGemIcon } from '@/components/app/cards/TipGemIcon';

const diamond = (id: string, box: Partial<DOMRect> = {}) => {
  const el = document.createElement('button');
  el.dataset.tipPost = id;
  const r = { left: 20, top: 300, width: 40, height: 24, ...box };
  el.getBoundingClientRect = () => ({ ...r, right: r.left + r.width, bottom: r.top + r.height }) as DOMRect;
  document.body.appendChild(el);
  return el;
};
const settle = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(400); }); };

beforeEach(() => { vi.useFakeTimers(); engine.flyInto.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('a gift sent to a post', () => {
  it('uses the same picture on the button as in the flight, for every gift', () => {
    for (const tier of GIFT_TIERS) {
      expect(`/gift-show/${enginePicture(tier.key)}`, tier.key).toBe(giftPicture(tier.key));
      expect(landsAfter(tier.key)).toBeLessThan(3);
    }
  });

  it('lands in the diamond that is on screen, then takes its place', async () => {
    const button = diamond('77');
    diamond('77', { top: 5000 });
    let land: () => void = () => {};
    let finish: () => void = () => {};
    engine.flyInto.mockImplementation((_c, _k, opts) => { land = opts.onLand; expect(opts.target().top).toBe(300); return { done: new Promise<void>((r) => { finish = r; }), stop() {} }; });
    const Seen = () => <i data-gift={usePostGift('77') ?? ''} />;
    const { container } = render(<Seen />);
    const landed = vi.fn();
    expect(canFlyToPost('77')).toBe(true);
    flyGiftToPost('77', 'rose', landed);
    await settle();
    expect(engine.flyInto).toHaveBeenCalledTimes(1);
    expect(document.querySelector('canvas[data-post-gift-flight]')).toBeTruthy();
    expect(landed).not.toHaveBeenCalled();
    act(() => land());
    expect(landed).toHaveBeenCalledTimes(1);
    expect(container.querySelector('i')!.dataset.gift).toBe('rose');
    await act(async () => { finish(); });
    expect(document.querySelector('canvas[data-post-gift-flight]')).toBeNull();
    expect(landed).toHaveBeenCalledTimes(1);
    button.remove();
  });

  it('holds a story until its gift has landed', async () => {
    const id = storyGem('s1');
    const button = diamond(id);
    let land: () => void = () => {};
    engine.flyInto.mockImplementation((_c, _k, opts) => { land = opts.onLand; return { done: new Promise<void>(() => {}), stop() {} }; });
    const Seen = ({ of }: { of: string }) => <i data-air={String(useGiftInAir(of))} />;
    const { container } = render(<><Seen of={id} /><Seen of={storyGem('s2')} /></>);
    const held = () => [...container.querySelectorAll('i')].map((i) => i.dataset.air);
    act(() => flyGiftToPost(id, 'rose', () => {}));
    expect(held()).toEqual(['true', 'false']);
    await settle();
    act(() => land());
    expect(held()).toEqual(['false', 'false']);
    button.remove();
  });

  it('still counts the tip when the diamond has gone', async () => {
    const landed = vi.fn();
    expect(canFlyToPost('78')).toBe(false);
    flyGiftToPost('78', 'star', landed);
    await settle();
    expect(engine.flyInto).not.toHaveBeenCalled();
    expect(landed).toHaveBeenCalledTimes(1);
  });

  it('remembers the last gift of each post on this device', () => {
    wearPostGift('5', 'rose');
    wearPostGift('5', 'crown');
    expect(new Map(JSON.parse(localStorage.getItem('riftn.postGifts')!)).get('5')).toBe('crown');
  });

  it('shows the gift instead of the gem', () => {
    const { container } = render(<TipGemIcon tipped gift="rocket" />);
    expect(container.querySelector('img')!.getAttribute('src')).toContain('/small/rocket.webp');
    expect(container.querySelector('[data-tip-gem]')).toBeTruthy();
  });
});
