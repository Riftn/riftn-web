import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { TipGiftPicture } from '@/components/app/tips/TipSheetParts';
import { fastDevice, forgetFastDevice, watchFrames } from '@/lib/fast-device';

/** A computer as the page sees it. */
function computer({ mouse = true, calm = false, cores = 16, memory }: { mouse?: boolean; calm?: boolean; cores?: number; memory?: number } = {}) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('hover') ? mouse : query.includes('reduced-motion') ? calm : false,
    media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
  Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => cores });
  Object.defineProperty(navigator, 'deviceMemory', { configurable: true, get: () => memory });
}

const picture = (tierKey: string, size?: 'large') => render(<TipGiftPicture tierKey={tierKey} amount="500" coin="/coin.png" size={size} />).container;

describe('gift pictures that move on a fast computer', () => {
  beforeEach(() => { forgetFastDevice(); });
  afterEach(() => { vi.unstubAllGlobals(); forgetFastDevice(); });

  it('stays a still picture on a phone, a slow computer, or when less motion is asked for', () => {
    for (const kind of [{ mouse: false }, { cores: 4 }, { memory: 4 }, { calm: true }]) {
      computer(kind);
      const view = picture('heart');
      expect(view.querySelector('[data-gift-alive]')).toBeNull();
      expect(view.querySelector('img')?.getAttribute('src')).toContain('/gift-show/clear/heart.webp');
    }
  });

  it('moves on a fast computer, each in its own way', () => {
    computer();
    expect(picture('heart').querySelector('[data-gift-alive]')?.getAttribute('data-move')).toBe('beat');
    expect(picture('crown').querySelector('[data-gift-alive]')?.getAttribute('data-move')).toBe('sway');
    expect(picture('crown').querySelector('.gift-alive-shine')).not.toBeNull();
  });

  it('turns the ones with real views, but not on the one big picture', () => {
    computer();
    const tile = picture('earth').querySelector('[data-gift-alive]') as HTMLElement;
    expect(tile.getAttribute('data-turn')).toBe('earth');
    expect(tile.style.getPropertyValue('--gift-sheet')).toContain('/gift-show/small/earth-turn.webp');
    expect(tile.querySelector('img')).toBeNull();
    const big = picture('earth', 'large').querySelector('[data-gift-alive]') as HTMLElement;
    expect(big.getAttribute('data-turn')).toBeNull();
    expect(big.querySelector('img')?.getAttribute('src')).toContain('/gift-show/clear/earth.webp');
  });

  it('always shows what it costs', () => {
    computer();
    expect(picture('rose').querySelector('[data-gift-cost]')?.textContent).toBe('500');
  });

  it('goes back to still pictures for the visit when frames keep arriving late', () => {
    computer();
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { queue.push(fn); return queue.length; });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const stop = watchFrames();
    for (let i = 0; i < 20; i += 1) { now += 16; queue.shift()?.(now); }
    expect(fastDevice()).toBe(true);
    for (let i = 0; i < 45; i += 1) { now += 45; queue.shift()?.(now); }
    expect(fastDevice()).toBe(false);
    expect(sessionStorage.getItem('riftn.calmMotion')).toBe('1');
    stop();
  });
});
