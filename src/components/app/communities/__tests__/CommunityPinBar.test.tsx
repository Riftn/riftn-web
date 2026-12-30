import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPinBar, type PinBarMessage } from '../CommunityPinBar';

const pin = (id: string, at: string, preview = `text ${id}`): PinBarMessage => ({ id, pinned_at: at, sender: `user ${id}`, preview });
const noop = () => {};
const base = { canUnpin: false, pendingId: null, onJump: noop, onUnpin: noop, onOpenList: noop };

beforeEach(() => localStorage.clear());

describe('CommunityPinBar', () => {
  it('renders nothing with no pins', () => {
    const { container } = render(<CommunityPinBar {...base} pins={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('is a solid theme surface, full width, never sticky or translucent', () => {
    const { container } = render(<CommunityPinBar {...base} pins={[pin('a', '2026-01-01')]} />);
    const bar = container.querySelector('[data-community-pin-bar]')!;
    const cls = bar.className;
    for (const token of ['bg-card', 'border-border', 'w-full', 'shrink-0', 'text-card-foreground']) expect(cls).toContain(token);
    expect(cls).not.toMatch(/sticky|backdrop-blur|bg-\w+(-\d+)?\/\d+|mx-\d/);
  });

  it('single pin: no segments or arrows, jump on tap', () => {
    const onJump = vi.fn();
    const { container } = render(<CommunityPinBar {...base} onJump={onJump} pins={[pin('a', '2026-01-01')]} />);
    expect(container.querySelector('[data-pin-segments]')).toBeNull();
    expect(container.querySelector('[data-pin-next]')).toBeNull();
    fireEvent.click(screen.getByText('text a'));
    expect(onJump).toHaveBeenCalledWith('a');
  });

  it('multiple pins: segmented count, arrows wrap, swipe steps, older pins reachable', () => {
    const onJump = vi.fn();
    const pins = [pin('c', '2026-03-01'), pin('b', '2026-02-01'), pin('a', '2026-01-01')];
    const { container } = render(<CommunityPinBar {...base} onJump={onJump} pins={pins} />);
    expect(container.querySelectorAll('[data-pin-segments] > span')).toHaveLength(3);
    expect(container.textContent).toMatch(/Pinned message/);
    fireEvent.click(container.querySelector('[data-pin-prev]')!);
    expect(screen.getByText('text a')).toBeTruthy();
    fireEvent.click(container.querySelector('[data-pin-next]')!);
    const bar = container.querySelector('[data-community-pin-bar]')!;
    fireEvent.touchStart(bar, { touches: [{ clientX: 200 }] });
    fireEvent.touchEnd(bar, { changedTouches: [{ clientX: 100 }] });
    fireEvent.click(screen.getByText('text b'));
    expect(onJump).toHaveBeenCalledWith('b');
  });

  it('unread dot only for pins newer than seen, and collapse is remembered', () => {
    const { container, unmount } = render(<CommunityPinBar {...base} seenAt="2026-01-15" pins={[pin('b', '2026-02-01'), pin('a', '2026-01-01')]} />);
    expect(container.querySelector('[data-pin-unread]')).toBeTruthy();
    fireEvent.click(container.querySelector('[data-pin-collapse]')!);
    unmount();
    const again = render(<CommunityPinBar {...base} seenAt="2026-03-01" pins={[pin('b', '2026-02-01')]} />);
    expect(again.container.querySelector('[data-collapsed]')).toBeTruthy();
    expect(again.container.querySelector('[data-pin-unread]')).toBeNull();
  });

  it('unpin only for people with the pin permission', () => {
    const onUnpin = vi.fn();
    const { container, rerender } = render(<CommunityPinBar {...base} pins={[pin('a', '2026-01-01')]} />);
    expect(container.querySelector('[data-pin-unpin]')).toBeNull();
    rerender(<CommunityPinBar {...base} canUnpin onUnpin={onUnpin} pins={[pin('a', '2026-01-01')]} />);
    fireEvent.click(container.querySelector('[data-pin-unpin]')!);
    expect(onUnpin).toHaveBeenCalledWith('a');
  });
});

describe('CommunityChat pin placement (scroll overlap)', () => {
  const src = readFileSync(resolve(__dirname, '../CommunityChat.tsx'), 'utf8');
  it('renders the pin row before, not inside, the scrolling viewport', () => {
    const bar = src.indexOf('<CommunityPinBar');
    const viewport = src.indexOf('data-community-chat-viewport');
    const scroller = src.indexOf('ref={scrollRef}');
    expect(bar).toBeGreaterThan(0);
    expect(bar).toBeLessThan(viewport);
    expect(viewport).toBeLessThan(scroller);
    expect(src).not.toMatch(/sticky top-0[^"]*bg-zinc-900\/85/);
    expect(src).toContain('<CommunityPinsPanel');
    expect(src).toContain('data-pin-return');
  });
});

describe('pins list filtering', async () => {
  const { filterPins } = await import('@/lib/community-pins');
  const item = (id: string, preview: string, extra: Partial<{ message_type: string; image_url: string | null }> = {}) => ({
    id, sender: `user ${id}`, preview, message_type: 'text', image_url: null, pinned_at: '2026-01-01', pinned_by: null, reactionCount: 0, ...extra,
  });
  const items = [item('a', 'rules here'), item('b', 'see https://riftn.com'), item('c', 'Media', { message_type: 'image', image_url: 'x.webp' })];
  it('filters by type and search, empty when nothing matches', () => {
    expect(filterPins(items, '', 'all').map(p => p.id)).toEqual(['a', 'b', 'c']);
    expect(filterPins(items, '', 'media').map(p => p.id)).toEqual(['c']);
    expect(filterPins(items, '', 'links').map(p => p.id)).toEqual(['b']);
    expect(filterPins(items, 'RULES', 'text').map(p => p.id)).toEqual(['a']);
    expect(filterPins(items, 'nope', 'all')).toEqual([]);
    expect(filterPins([], '', 'all')).toEqual([]);
  });
});
