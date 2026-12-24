import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { estimateDesktopRow } from '@/lib/feed-row-estimate';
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
