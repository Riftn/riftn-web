import { act, fireEvent, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { estimateDesktopRow, estimatePhoneRow } from '@/lib/feed-row-estimate';
import { noteImageSizes } from '@/lib/image-size-hints';
import { useScrollParkedPointer } from '@/hooks/use-scroll-parked-pointer';
import { useRef } from 'react';
import type { ImagePost, TextPost, VideoItem } from '@/types/feed.types';

const getPostReposters = vi.fn();
vi.mock('@/lib/api/dehub', () => ({ getPostReposters: (...args: unknown[]) => getPostReposters(...args) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: null }) }));
vi.mock('@/lib/desktop-pointer', () => ({ isDesktopPointer: () => true }));

describe('height of a post before it is drawn', () => {
  beforeEach(() => { vi.stubGlobal('innerHeight', 900); });
  afterEach(() => { vi.unstubAllGlobals(); });
  const image = (file: string, extra = {}) => ({ type: 'image' as const, data: { image: `https://cdn/x/${file}`, ...extra } as ImagePost });

  // Real cards measured on riftn.com at 1440x900.
  it('lands within a line of the real card', () => {
    noteImageSizes([{ imageSizes: [{ f: 'tall.jpg', w: 3024, h: 4032 }, { f: 'wide.jpg', w: 480, h: 280 }] }]);
    expect(Math.abs(estimateDesktopRow(image('tall.jpg')) - 822)).toBeLessThan(24);
    expect(Math.abs(estimateDesktopRow(image('tall.jpg', { title: 'molten sky' })) - 848)).toBeLessThan(24);
    expect(Math.abs(estimateDesktopRow(image('wide.jpg', { title: 'How do you explain this?' })) - 565)).toBeLessThan(24);
  });

  it('makes room for the post it quotes', () => {
    noteImageSizes([{ imageSizes: [{ f: 'tall.jpg', w: 3024, h: 4032 }] }]);
    const quotedPost = { name: 'Bet responsibly', description: 'Know when to stop.' };
    expect(Math.abs(estimateDesktopRow(image('tall.jpg', { description: 'Boom', quotedPost })) - 1012)).toBeLessThan(36);
  });

  it('expects an unmeasured live replay to be upright', () => {
    const live = { type: 'video' as const, data: { isLivePost: true, title: 'Test' } as VideoItem };
    expect(Math.abs(estimateDesktopRow(live) - 847)).toBeLessThan(24);
  });

  it('grows with the text and stops at the clamp', () => {
    const text = (content: string) => estimateDesktopRow({ type: 'post', data: { content } as TextPost });
    expect(text('one\ntwo')).toBeGreaterThan(text('one'));
    expect(text('line\n'.repeat(40))).toBe(text('line\n'.repeat(80)));
  });
});

describe('height of a post before it is drawn on a phone', () => {
  beforeEach(() => { vi.stubGlobal('innerWidth', 393); vi.stubGlobal('innerHeight', 852); });
  afterEach(() => { vi.unstubAllGlobals(); });
  const off = (row: Parameters<typeof estimatePhoneRow>[0], real: number) => Math.abs(estimatePhoneRow(row) - real);
  const post = (content: string, extra = {}) => ({ type: 'post' as const, data: { content, ...extra } as TextPost });
  const video = (title: string, extra = {}) => ({ type: 'video' as const, data: { title, storedAspect: 0.5625, ...extra } as VideoItem });
  const image = (file: string, extra = {}) => ({ type: 'image' as const, data: { image: `https://cdn/x/${file}`, ...extra } as ImagePost });

  // Real cards measured on riftn.com at 393x852.
  it('lands within a few pixels of the real card', () => {
    noteImageSizes([{ imageSizes: [{ f: 'upright.jpg', w: 800, h: 1000 }, { f: 'low.jpg', w: 1500, h: 1000 }] }]);
    expect(off(post('Good morning everyone'), 183)).toBeLessThan(6);
    expect(off(post('A second line starts once the words no longer fit beside each other.'), 206)).toBeLessThan(6);
    expect(off(video('A clip with a short name'), 642)).toBeLessThan(6);
    expect(off(video('Wide one', { storedAspect: 16 / 9 }), 371)).toBeLessThan(6);
    expect(off(image('upright.jpg', { description: 'One line' }), 614)).toBeLessThan(6);
    expect(off(image('low.jpg', { description: 'One line', repostCount: 1 }), 433)).toBeLessThan(6);
  });

  it('knows an article by its cover and its button, not by its words', () => {
    const article = post('', { title: 'How the reef was mapped', articleBody: 'Long read', articleImageUrl: 'https://cdn/x/reef.jpg' });
    expect(off(article, 425.5)).toBeLessThan(6);
    vi.stubGlobal('innerWidth', 360);
    expect(off(article, 405)).toBeLessThan(6);
  });

  it('stops at the same line as the caption, and leaves room for its button', () => {
    expect(off(post('word '.repeat(200)), 320)).toBeLessThan(6);
    expect(estimatePhoneRow(post('word '.repeat(200)))).toBe(estimatePhoneRow(post('word '.repeat(900))));
  });

  it('makes room for the card under a link', () => {
    expect(estimatePhoneRow(post('Read this https://example.com/a')) - estimatePhoneRow(post('Read this'))).toBeGreaterThan(200);
  });

  it('is worked out again when the phone is turned', () => {
    const clip = video('Wide one', { storedAspect: 16 / 9 });
    const upright = estimatePhoneRow(clip);
    vi.stubGlobal('innerWidth', 600);
    expect(estimatePhoneRow(clip)).toBeGreaterThan(upright);
  });
});

describe('Show more under a long caption', () => {
  let report: (() => void) | undefined;
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { report = cb; } observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(60);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('is there in the frame that measures the text, and stays while a translation lands', async () => {
    const { FeedCaptionExpander } = await import('@/components/app/cards/FeedCaptionExpander');
    const view = render(<FeedCaptionExpander textKey="hola"><p>hola</p></FeedCaptionExpander>);
    const button = () => view.container.querySelector('[data-caption-more]');
    expect(button()).toBeNull();
    // Outside act(), as the browser calls it: drawn by the time it returns.
    report!();
    expect(button()).not.toBeNull();
    view.rerender(<FeedCaptionExpander textKey="hello"><p>hello</p></FeedCaptionExpander>);
    expect(button()).not.toBeNull();
  });
});

describe('the reposted line', () => {
  it('holds its place while the name loads', async () => {
    const { FeedRepostedLine } = await import('@/components/app/cards/FeedRepostedLine');
    getPostReposters.mockReturnValue(new Promise(() => {}));
    const show = (repostCount: number) => render(
      <QueryClientProvider client={new QueryClient()}><FeedRepostedLine tokenId={7} repostCount={repostCount} /></QueryClientProvider>,
    ).container;
    expect(show(1).firstElementChild).not.toBeNull();
    expect(show(0).firstElementChild).toBeNull();
  });
});

describe('scrolling under a still mouse', () => {
  function Feed() {
    const ref = useRef<HTMLDivElement>(null);
    useScrollParkedPointer(ref);
    return <div ref={ref} data-testid="feed" />;
  }
  const move = (x: number) => {
    const event = new Event('pointermove');
    Object.assign(event, { movementX: x, movementY: 0 });
    document.dispatchEvent(event);
  };
  it('parks hover effects until the mouse really moves', () => {
    const feed = render(<Feed />).getByTestId('feed');
    window.dispatchEvent(new Event('wheel'));
    expect(feed.hasAttribute('data-scroll-parked')).toBe(true);
    move(0);
    expect(feed.hasAttribute('data-scroll-parked')).toBe(true);
    move(3);
    expect(feed.hasAttribute('data-scroll-parked')).toBe(false);
  });
});

describe('opening and closing a long caption', () => {
  let report: (() => void) | undefined;
  let runs: { frames: { height: string }[]; onfinish: (() => void) | null; cancel: () => void }[];
  beforeEach(() => {
    runs = [];
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { report = cb; } observe() {} unobserve() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { height: this.hasAttribute('data-caption-scroll') ? 260 : 60, top: 0 } as DOMRect;
    });
    HTMLElement.prototype.animate = function (frames: unknown) {
      const run = { frames, onfinish: null, cancel: () => {}, effect: null };
      runs.push(run as never);
      return run as never;
    };
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as { animate?: unknown }).animate;
  });

  it('glides between its two heights and keeps the full text until it is small again', async () => {
    const { FeedCaptionExpander } = await import('@/components/app/cards/FeedCaptionExpander');
    const view = render(<FeedCaptionExpander textKey="glide"><p>words</p></FeedCaptionExpander>);
    act(() => report!());
    const box = () => view.container.querySelector('[data-caption-scroll]');
    const button = () => view.container.querySelector('button')!;

    fireEvent.click(button());
    expect(box()).not.toBeNull();
    expect(runs[0].frames).toEqual([{ height: '60px' }, { height: '260px' }]);
    act(() => runs[0].onfinish!());

    fireEvent.click(button());
    expect(runs[1].frames).toEqual([{ height: '260px' }, { height: '60px' }]);
    expect(box()).not.toBeNull();
    act(() => runs[1].onfinish!());
    expect(box()).toBeNull();
    expect(view.container.querySelector('[data-caption-more]')).not.toBeNull();
  });
});
