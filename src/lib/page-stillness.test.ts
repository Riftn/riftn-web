import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isBackgroundPaused } from '@/lib/background-gate';
import { holdPageStill } from '@/lib/page-stillness';

class FakeEffect {
  constructor(public target: Element, private iterations: number, private duration: number | string) {}
  getTiming() { return { iterations: this.iterations, duration: this.duration }; }
}

const moving = (target: Element, iterations = Infinity, playbackRate = 1, duration: number | string = 300, timeline: unknown = document.timeline) =>
  ({ effect: new FakeEffect(target, iterations, duration), playState: 'running', playbackRate, timeline }) as unknown as Animation;

let running: Animation[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('KeyframeEffect', FakeEffect);
  document.getAnimations = () => running;
  document.body.innerHTML = '<div id="root"><i id="ring"></i><b id="toast"></b><div class="signin-rift"><u id="rift"></u></div></div><div data-login-modal><s id="clip"></s></div>';
});

afterEach(() => {
  running = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const el = (id: string) => document.getElementById(id)!;

describe('holdPageStill', () => {
  it('stops the endless animations of the page and gives them back their speed', () => {
    const ring = moving(el('ring'), Infinity, 1.5);
    running = [ring];
    const letGo = holdPageStill();
    expect(isBackgroundPaused()).toBe(true);
    vi.advanceTimersByTime(500);
    expect(ring.playbackRate).toBe(0);
    letGo();
    expect(ring.playbackRate).toBe(1.5);
    expect(isBackgroundPaused()).toBe(false);
  });

  it('leaves the sign in screens and anything that ends by itself alone', () => {
    const rift = moving(el('rift'));
    const clip = moving(el('clip'));
    const toast = moving(el('toast'), 1);
    running = [rift, clip, toast];
    const letGo = holdPageStill();
    vi.advanceTimersByTime(500);
    expect([rift, clip, toast].map((a) => a.playbackRate)).toEqual([1, 1, 1]);
    letGo();
  });

  it('stops a slow bar but not what follows the scroll', () => {
    const bar = moving(el('ring'), 1, 1, 5200);
    const feed = moving(el('toast'), 1, 1, 'auto', {});
    running = [bar, feed];
    const letGo = holdPageStill();
    vi.advanceTimersByTime(500);
    expect([bar.playbackRate, feed.playbackRate]).toEqual([0, 1]);
    letGo();
    expect(bar.playbackRate).toBe(1);
  });

  it('also stops what starts while the sheet is up', () => {
    const letGo = holdPageStill();
    vi.advanceTimersByTime(500);
    const late = moving(el('ring'));
    running = [late];
    el('ring').dispatchEvent(new Event('animationstart', { bubbles: true }));
    vi.advanceTimersByTime(500);
    expect(late.playbackRate).toBe(0);
    letGo();
    expect(late.playbackRate).toBe(1);
  });

  it('keeps the page still while a second hold is open', () => {
    const ring = moving(el('ring'));
    running = [ring];
    const first = holdPageStill();
    vi.advanceTimersByTime(500);
    const second = holdPageStill();
    first();
    expect(isBackgroundPaused()).toBe(true);
    second();
    expect(isBackgroundPaused()).toBe(false);
  });
});
