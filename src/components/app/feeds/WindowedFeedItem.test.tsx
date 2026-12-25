import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WindowedFeedItem } from './WindowedFeedItem';
import { dockRetainedPost, registerRetainedPost, type RetainedPostEntry } from '@/lib/retained-post-surface';

let intersect: IntersectionObserverCallback;
let arrive: IntersectionObserverCallback;
/** The long reach phones get once the first screen is up. */
let runway: IntersectionObserverCallback | undefined;
let resize: ResizeObserverCallback;
beforeEach(() => {
  runway = undefined;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      if (options?.rootMargin?.includes('5000px')) runway = callback;
      else if (options?.rootMargin) intersect = callback; else arrive = callback;
    }
    observe() {} unobserve() {} disconnect() {}
  });
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { resize = callback; }
    observe() {} unobserve() {} disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function visibility(element: Element, visible: boolean, height = 520) {
  const entry = { target: element, isIntersecting: visible, boundingClientRect: { height } } as IntersectionObserverEntry;
  act(() => {
    intersect([entry], {} as IntersectionObserver);
    if (!visible) runway?.([entry], {} as IntersectionObserver);
  });
}

describe('windowed feed cards', () => {
  it('uses the current layout estimate until a slot has a real measurement', () => {
    const slot = (estimatedHeight: number) => <WindowedFeedItem estimatedHeight={estimatedHeight} data-testid="slot">Media</WindowedFeedItem>;
    const view = render(slot(660));
    view.rerender(slot(480));
    expect(screen.getByTestId('slot').style.height).toBe('480px');
  });

  it('mounts near the viewport and preserves the measured scroll runway when released', () => {
    const view = render(<WindowedFeedItem estimatedHeight={520} data-testid="slot"><span>Heavy media</span></WindowedFeedItem>);
    const slot = screen.getByTestId('slot');
    expect(screen.queryByText('Heavy media')).toBeNull();
    expect(slot.style.height).toBe('520px');
    visibility(slot, true);
    expect(screen.getByText('Heavy media')).toBeTruthy();
    act(() => resize([{ target: slot, borderBoxSize: [{ blockSize: 731 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver));
    visibility(slot, false, 731);
    expect(screen.queryByText('Heavy media')).toBeNull();
    expect(slot.style.height).toBe('731px');
    view.rerender(<WindowedFeedItem estimatedHeight={480} data-testid="slot"><span>Updated media</span></WindowedFeedItem>);
    expect(slot.style.height).toBe('731px');
    visibility(slot, true, 731);
    expect(screen.getByText('Updated media')).toBeTruthy();
    expect(slot.style.height).toBe('');
  });

  it('leaves at the height the card has now, not the one it had when it left the screen', () => {
    render(<WindowedFeedItem eager estimatedHeight={520} data-testid="slot"><span>Card</span></WindowedFeedItem>);
    const slot = screen.getByTestId('slot');
    act(() => resize([{ target: slot, borderBoxSize: [{ blockSize: 663 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver));
    visibility(slot, false, 642);
    expect(slot.style.height).toBe('663px');
  });

  it('shows the loading shape until the card is drawn, and draws it on reaching the screen', () => {
    render(<WindowedFeedItem estimatedHeight={520} bones={<i data-testid="bones" />} data-testid="slot"><span>Card</span></WindowedFeedItem>);
    const slot = screen.getByTestId('slot');
    expect(screen.getByTestId('bones')).toBeTruthy();
    act(() => arrive([{ target: slot, isIntersecting: true } as unknown as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(screen.getByText('Card')).toBeTruthy();
    expect(screen.queryByTestId('bones')).toBeNull();
  });

  it('paints eager cards immediately and retains focused or hidden cached cards', () => {
    render(<WindowedFeedItem eager estimatedHeight={520} data-testid="slot"><input aria-label="Reply" /></WindowedFeedItem>);
    const slot = screen.getByTestId('slot'), input = screen.getByRole('textbox');
    input.focus();
    visibility(slot, false);
    expect(screen.getByRole('textbox')).toBeTruthy();
    (input as HTMLElement).blur();
    visibility(slot, false, 0);
    expect(screen.getByRole('textbox')).toBeTruthy();
    visibility(slot, false);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('keeps an open thread across delayed exits after returning to desktop', () => {
    const card = (child: React.ReactNode) => (
      <WindowedFeedItem eager estimatedHeight={520} data-testid="slot">{child}</WindowedFeedItem>
    );
    const view = render(card(<span data-feed-split-anchor hidden />));
    const slot = screen.getByTestId('slot');
    view.rerender(card(<div data-comments-inline />));
    visibility(slot, false);
    expect(slot.dataset.feedMounted).toBe('true');
    view.rerender(card(null));
    visibility(slot, false);
    expect(slot.dataset.feedMounted).toBe('false');
  });

  it('keeps the source of a portalled comments split mounted', () => {
    render(<WindowedFeedItem eager estimatedHeight={520} data-testid="slot">
      <span data-feed-split-anchor hidden />
    </WindowedFeedItem>);
    const slot = screen.getByTestId('slot');
    visibility(slot, false);
    expect(slot.dataset.feedMounted).toBe('true');
  });

  it('does not dismiss a card-owned open dialog when its card leaves the window', () => {
    render(<WindowedFeedItem eager estimatedHeight={520} data-testid="slot"><div role="dialog" aria-modal="true">Reply</div></WindowedFeedItem>);
    visibility(screen.getByTestId('slot'), false);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('keeps a docked post mounted when its source leaves the observer window', () => {
    render(<WindowedFeedItem eager estimatedHeight={520} vanishOnDislike="retained-window" data-testid="slot">
      <div data-testid="source"><div data-testid="card">Retained post</div></div>
    </WindowedFeedItem>);
    const source = screen.getByTestId('source') as HTMLDivElement;
    const card = screen.getByTestId('card') as HTMLDivElement;
    const dock = document.createElement('div');
    document.body.appendChild(dock);
    const entry: RetainedPostEntry = { id: 'retained-window', source, container: card, dock: null, restore: null };
    let unregister = () => {}, restore = () => {};
    act(() => {
      unregister = registerRetainedPost(entry);
      restore = dockRetainedPost(entry, dock);
    });
    visibility(screen.getByTestId('slot'), false);
    expect(screen.getByTestId('source')).toBe(source);
    expect(dock.contains(card)).toBe(true);
    act(() => { restore(); unregister(); });
    expect(source.contains(card)).toBe(true);
    dock.remove();
    visibility(screen.getByTestId('slot'), false);
    expect(screen.queryByTestId('card')).toBeNull();
  });
});

describe('while the feed is moving', () => {
  const slots = (count: number) => render(<>{Array.from({ length: count }, (_, i) =>
    <WindowedFeedItem key={i} eager estimatedHeight={520} data-testid={`slot${i}`}><span>Card {i}</span></WindowedFeedItem>)}</>);
  const drawn = (i: number) => screen.getByTestId(`slot${i}`).dataset.feedMounted;
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('innerWidth', 390); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('clears posts that left only once it has come to rest', () => {
    slots(2);
    act(() => { window.dispatchEvent(new Event('scroll')); });
    visibility(screen.getByTestId('slot0'), false);
    visibility(screen.getByTestId('slot1'), false);
    expect([drawn(0), drawn(1)]).toEqual(['true', 'true']);
    // Back before it settled: it was never taken down.
    visibility(screen.getByTestId('slot1'), true);
    act(() => { vi.advanceTimersByTime(1000); });
    expect([drawn(0), drawn(1)]).toEqual(['false', 'true']);
  });

  it('never keeps more than a handful waiting', () => {
    slots(10);
    act(() => { window.dispatchEvent(new Event('scroll')); });
    for (let i = 0; i < 10; i++) visibility(screen.getByTestId(`slot${i}`), false);
    act(() => { vi.advanceTimersByTime(200); });
    expect(Array.from({ length: 10 }, (_, i) => drawn(i)).filter(v => v === 'true')).toHaveLength(8);
    expect(drawn(0)).toBe('false');
  });

  it('draws posts ahead one at a time, the nearest first', () => {
    render(<>{[0, 1, 2].map(i => <WindowedFeedItem key={i} estimatedHeight={520} data-testid={`slot${i}`}><span>Card {i}</span></WindowedFeedItem>)}</>);
    const ahead = (i: number, top: number) => ({ target: screen.getByTestId(`slot${i}`), isIntersecting: true, boundingClientRect: { top, bottom: top + 520, height: 520 } }) as unknown as IntersectionObserverEntry;
    // Coming back up the feed: the last one is the nearest.
    act(() => intersect([ahead(0, -2000), ahead(1, -1400), ahead(2, -800)], {} as IntersectionObserver));
    expect([drawn(0), drawn(1), drawn(2)]).toEqual(['false', 'false', 'false']);
    act(() => { vi.advanceTimersByTime(17); });
    expect([drawn(0), drawn(1), drawn(2)]).toEqual(['false', 'false', 'true']);
    // The next starts only once the last is on the page.
    act(() => { vi.advanceTimersByTime(60); });
    expect([drawn(0), drawn(1), drawn(2)]).toEqual(['false', 'true', 'true']);
    act(() => { vi.advanceTimersByTime(17); });
    expect([drawn(0), drawn(1), drawn(2)]).toEqual(['true', 'true', 'true']);
  });

  describe('and then rests', () => {
    let gaps: IdleRequestCallback[];
    /** The page is idle for a moment, with this many ms to spare. */
    const idle = (left = 40) => act(() => { gaps.splice(0).forEach(run => run({ didTimeout: false, timeRemaining: () => left })); });
    const empty = (count: number) => render(<>{Array.from({ length: count }, (_, i) =>
      <WindowedFeedItem key={i} estimatedHeight={520} data-testid={`slot${i}`}><span>Card {i}</span></WindowedFeedItem>)}</>);
    const at = (i: number, top: number, isIntersecting = true) => ({ target: screen.getByTestId(`slot${i}`), isIntersecting, boundingClientRect: { top, bottom: top + 520, height: 520 } }) as unknown as IntersectionObserverEntry;
    const reach = (...entries: IntersectionObserverEntry[]) => act(() => runway!(entries, {} as IntersectionObserver));
    const swipe = () => act(() => { window.dispatchEvent(new Event('scroll')); });
    const touch = (type: 'touchstart' | 'touchend') => act(() => { window.dispatchEvent(Object.assign(new Event(type), { touches: type === 'touchstart' ? [{}] : [] })); });
    const settle = () => act(() => { vi.advanceTimersByTime(600); });
    beforeEach(() => {
      gaps = [];
      vi.stubGlobal('requestIdleCallback', (run: IdleRequestCallback) => gaps.push(run));
    });

    it('draws posts far ahead one per idle moment, the nearest first', () => {
      empty(3);
      swipe();
      reach(at(2, 4200), at(1, 3600), at(0, 3000));
      idle();
      expect([drawn(0), drawn(1), drawn(2)]).toEqual(['true', 'false', 'false']);
      idle(1); // No room left in this gap.
      expect(drawn(1)).toBe('false');
      idle();
      expect([drawn(0), drawn(1), drawn(2)]).toEqual(['true', 'true', 'false']);
      // Not under a moving finger; the glide after it is fine.
      touch('touchstart');
      idle();
      expect(drawn(2)).toBe('false');
      touch('touchend');
      settle();
      idle();
      expect(drawn(2)).toBe('true');
    });

    it('draws what the scroll reaches next before far posts, and clears old ones last', () => {
      empty(3);
      swipe();
      act(() => intersect([at(0, 900)], {} as IntersectionObserver));
      idle();
      expect(drawn(0)).toBe('true');
      reach(at(0, -4000, false), at(1, 4200));
      act(() => intersect([at(2, 1500)], {} as IntersectionObserver));
      settle();
      idle();
      expect([drawn(0), drawn(1), drawn(2)]).toEqual(['true', 'false', 'true']);
      idle();
      expect([drawn(0), drawn(1), drawn(2)]).toEqual(['true', 'true', 'true']);
      idle();
      expect([drawn(0), drawn(1), drawn(2)]).toEqual(['false', 'true', 'true']);
    });

    it('lets a post go only when it is past the far reach', () => {
      empty(1);
      swipe();
      act(() => intersect([at(0, 900)], {} as IntersectionObserver));
      idle();
      expect(drawn(0)).toBe('true');
      act(() => intersect([at(0, 3200, false)], {} as IntersectionObserver));
      settle();
      idle();
      expect(drawn(0)).toBe('true');
      reach(at(0, 6200, false));
      settle();
      idle();
      expect(drawn(0)).toBe('false');
    });

    it('keeps to the near reach on a data saver', () => {
      vi.stubGlobal('navigator', { ...navigator, connection: { saveData: true } });
      empty(1);
      swipe();
      expect(runway).toBeUndefined();
    });
  });
});

// The feed is cut off under the bar at the top, and an observer reports a post
// as gone the moment it slides under that cut, however wide its margin.
describe('posts the reader has just passed', () => {
  let scrollY = 0;
  const tops = [-2080, -1400, -800, -200, 400];
  const drawn = () => tops.map((_, i) => screen.getByTestId(`slot${i}`).dataset.feedMounted === 'true');
  const place = (i: number) => {
    const top = tops[i] - scrollY;
    return { top, bottom: top + 520, height: 520 } as DOMRect;
  };
  const show = (eager: boolean) => {
    render(<>{tops.map((_, i) => <WindowedFeedItem key={i} eager={eager} estimatedHeight={520} data-testid={`slot${i}`}><span>Card {i}</span></WindowedFeedItem>)}</>);
    tops.forEach((_, i) => { screen.getByTestId(`slot${i}`).getBoundingClientRect = () => place(i); });
  };
  /** What the observer says: only posts with something left below the bar count. */
  const observe = () => act(() => intersect(tops.map((_, i) => ({
    target: screen.getByTestId(`slot${i}`), isIntersecting: place(i).bottom > 60, boundingClientRect: place(i),
  }) as unknown as IntersectionObserverEntry), {} as IntersectionObserver));
  const scrollTo = (y: number) => {
    scrollY = y;
    vi.stubGlobal('scrollY', y);
    act(() => { document.dispatchEvent(new Event('scroll', { bubbles: true })); vi.advanceTimersByTime(20); });
  };
  beforeEach(() => { vi.useFakeTimers(); scrollY = 0; vi.stubGlobal('scrollY', 0); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('stay drawn, and go once they are well out of reach', () => {
    show(true);
    observe();
    expect(drawn()).toEqual([true, true, true, true, true]);
    scrollTo(400);
    expect(drawn()).toEqual([false, true, true, true, true]);
    scrollTo(1100);
    expect(drawn()).toEqual([false, false, true, true, true]);
  });

  it('are drawn again on the way back up, before they reach the screen', () => {
    show(true);
    scrollTo(2600);
    observe();
    expect(drawn()).toEqual([false, false, false, false, false]);
    scrollTo(1800);
    act(() => { vi.advanceTimersByTime(3000); });
    // The last two are 880 and 1,480px above the screen, the one before them 2,080px.
    expect(drawn()).toEqual([false, false, false, true, true]);
  });

  it('are made ready when a list opens part of the way down', () => {
    show(false);
    observe();
    act(() => { vi.advanceTimersByTime(6000); });
    expect(drawn()).toEqual([true, true, true, true, true]);
  });

  it('are let go after a jump to the top leaves them far below', () => {
    show(true);
    observe();
    scrollTo(-6000);
    // The fourth never left the observer's sight, so that one is the observer's.
    expect(drawn().slice(0, 3)).toEqual([false, false, false]);
  });
});

describe('disliked feed cards', () => {
  it('fold away when the viewer dislikes the post, and stay gone on remount until undone', async () => {
    const { hideDislikedPost, restoreDislikedPost } = await import('@/lib/disliked-posts-store');
    vi.useFakeTimers();
    try {
      const view = render(<WindowedFeedItem eager estimatedHeight={520} vanishOnDislike="9001" data-testid="slot"><span>Post</span></WindowedFeedItem>);
      act(() => hideDislikedPost('9001'));
      expect(screen.getByTestId('slot').dataset.dislikeVanish).toBe('leaving');
      act(() => { vi.advanceTimersByTime(1000); });
      expect(screen.queryByTestId('slot')).toBeNull();

      view.unmount();
      render(<WindowedFeedItem eager estimatedHeight={520} vanishOnDislike="9001" data-testid="again"><span>Post</span></WindowedFeedItem>);
      expect(screen.queryByTestId('again')).toBeNull();
      act(() => restoreDislikedPost('9001'));
      expect(screen.getByTestId('again')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
