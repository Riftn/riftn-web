import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdFeedPlace } from './use-hold-feed-place';

type Post = HTMLElement & { h: number };
let laidOut: () => void;
let scrollY: number;
let column: HTMLElement;
let stop: () => void;

function post(h: number): Post {
  const element = document.createElement('div') as unknown as Post;
  element.h = h;
  element.getBoundingClientRect = () => {
    let top = column.getBoundingClientRect().top;
    for (const row of column.children) { if (row === element) break; top += (row as Post).h; }
    return { top, bottom: top + element.h } as DOMRect;
  };
  return element;
}
const at = (index: number) => column.children[index] as Post;
const onScreen = (element: Element) => element.getBoundingClientRect().top;
/** The page moves by itself or under a finger, and the browser says so. */
function moveTo(y: number) { scrollY = y; document.dispatchEvent(new Event('scroll')); }

describe('holding the reader\'s place in a list of posts', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(run: () => void) { laidOut = run; }
      observe() {}
      disconnect() {}
    });
    vi.stubGlobal('innerHeight', 800);
    window.scrollBy = ((to: ScrollToOptions) => moveTo(scrollY + (to.top ?? 0))) as typeof window.scrollBy;
    scrollY = 0;
    const root = document.createElement('div');
    root.dataset.feedRoot = '';
    column = document.createElement('div');
    root.append(column);
    document.body.append(root);
    Object.defineProperty(column, 'offsetParent', { get: () => document.body, configurable: true });
    // The list starts 100px down the page.
    column.getBoundingClientRect = () => ({ top: 100 - scrollY }) as DOMRect;
    column.append(...[300, 300, 300, 300, 300, 300].map(post));
    stop = holdFeedPlace(column);
    laidOut();
  });
  afterEach(() => { stop(); document.body.replaceChildren(); vi.unstubAllGlobals(); });

  it('keeps the post still when one above it grows, shrinks or joins, and never twice', () => {
    moveTo(900);
    const reading = at(2);
    const before = onScreen(reading);
    at(0).h = 420;
    laidOut();
    expect(onScreen(reading)).toBe(before);
    at(1).h = 210;
    laidOut();
    expect(onScreen(reading)).toBe(before);
    column.prepend(post(80));
    laidOut();
    laidOut();
    expect(onScreen(reading)).toBe(before);
    expect(scrollY).toBe(900 + 120 - 90 + 80);
  });

  it('does it in the middle of a glide, without pulling the page back', () => {
    window.dispatchEvent(new Event('touchmove'));
    moveTo(700);
    moveTo(900);
    at(0).h = 400;
    laidOut();
    expect(scrollY).toBe(1000);
  });

  it('leaves the page alone when what changed is on screen or below', () => {
    moveTo(900);
    at(2).h = 500;
    at(5).h = 90;
    column.append(post(300));
    laidOut();
    expect(scrollY).toBe(900);
  });

  it('lets new posts be seen at the top of the list', () => {
    moveTo(60);
    column.prepend(post(200));
    laidOut();
    expect(scrollY).toBe(60);
  });

  it('does not stop the page on its way to the top after a tap', () => {
    window.dispatchEvent(new Event('click'));
    moveTo(900);
    at(0).h = 400;
    laidOut();
    expect(scrollY).toBe(900);
  });

  it('is the only one holding, and hands it back when the list goes', () => {
    const root = column.parentElement!;
    expect(root.style.overflowAnchor).toBe('none');
    stop();
    expect(root.style.overflowAnchor || '').toBe('');
  });

  it('starts afresh when the list was off screen in another tab', () => {
    moveTo(900);
    Object.defineProperty(column, 'offsetParent', { get: () => null, configurable: true });
    laidOut();
    Object.defineProperty(column, 'offsetParent', { get: () => document.body, configurable: true });
    at(0).h = 420;
    laidOut();
    expect(scrollY).toBe(900);
  });

  describe('where moving the page ends the glide', () => {
    const shifted = () => parseFloat(column.style.marginTop) || 0;
    const touch = (type: string, fingers: number) => window.dispatchEvent(Object.assign(new Event(type), { touches: Array(fingers) }));
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
      stop();
      column.getBoundingClientRect = () => ({ top: 100 - scrollY + shifted() }) as DOMRect;
      stop = holdFeedPlace(column, true);
      laidOut();
    });
    afterEach(() => { vi.useRealTimers(); });

    it('shifts the list during the glide and lets the page take it over at rest', () => {
      moveTo(900);
      const reading = at(2);
      const before = onScreen(reading);
      at(0).h = 420;
      laidOut();
      expect([scrollY, onScreen(reading)]).toEqual([900, before]);
      vi.advanceTimersByTime(100);
      moveTo(960);
      column.prepend(post(80));
      laidOut();
      expect([scrollY, onScreen(reading)]).toEqual([960, before - 60]);
      vi.advanceTimersByTime(100);
      expect(scrollY).toBe(960);
      vi.advanceTimersByTime(300);
      expect([scrollY, shifted(), onScreen(reading)]).toEqual([1160, 0, before - 60]);
    });

    it('waits for the finger to lift, and moves a page at rest straight away', () => {
      touch('touchstart', 1);
      moveTo(900);
      at(0).h = 420;
      vi.advanceTimersByTime(1000);
      laidOut();
      vi.advanceTimersByTime(1000);
      expect([scrollY, shifted()]).toEqual([900, -120]);
      touch('touchend', 0);
      vi.advanceTimersByTime(200);
      expect([scrollY, shifted()]).toEqual([1020, 0]);
      at(0).h = 400;
      laidOut();
      expect([scrollY, shifted()]).toEqual([1000, 0]);
    });

    it('takes over at once when the top of the list comes into view', () => {
      moveTo(900);
      at(0).h = 420;
      laidOut();
      moveTo(500);
      expect(shifted()).toBe(-120);
      moveTo(-30);
      expect([scrollY, shifted()]).toEqual([90, 0]);
    });

    it('takes its shift back when the list goes', () => {
      moveTo(900);
      at(0).h = 420;
      laidOut();
      stop();
      expect(column.style.marginTop).toBe('');
    });
  });
});
