import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagesNavGlyph } from '@/components/app/navigation/MessagesNavGlyph';
import { NotificationBell } from '@/components/app/navigation/NotificationBell';
import { UnreadCountChip } from '@/components/app/chat/UnreadCountChip';

describe('navigation unread dot', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('reduce-motion');
  });

  it.each([NotificationBell, MessagesNavGlyph])('flashes only for increases and clears on read', Icon => {
    const { container, rerender } = render(<Icon unread={2} />);
    const dot = container.querySelector('.nav-unread-dot')!;
    const cancel = vi.fn();
    const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({ cancel }));
    Object.defineProperty(dot, 'animate', { value: animate });
    rerender(<Icon unread={2} />);
    rerender(<Icon unread={1} />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<Icon unread={4} />);
    expect(animate).toHaveBeenCalledTimes(1);
    const [frames, options] = animate.mock.calls[0];
    const opacity = frames.map(frame => Number(frame.opacity));
    expect(opacity.filter((value, i) => i > 0 && value > opacity[i - 1])).toHaveLength(3);
    expect(opacity[opacity.length - 1]).toBe(1);
    expect(options.duration).toBe(1560);
    rerender(<Icon unread={5} />);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(animate).toHaveBeenCalledTimes(2);
    rerender(<Icon unread={0} />);
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(container.querySelector('.nav-unread-dot')).toBeNull();
    rerender(<Icon unread={1} />);
    expect(container.querySelector('.nav-unread-dot')).not.toBeNull();
  });

  it('does not replay inactive arrivals or animate with reduced motion', () => {
    const { container, rerender } = render(<NotificationBell unread={1} />);
    const dot = container.querySelector('.nav-unread-dot')!;
    const animate = vi.fn();
    Object.defineProperty(dot, 'animate', { value: animate });
    rerender(<NotificationBell unread={3} active={false} />);
    rerender(<NotificationBell unread={3} />);
    document.documentElement.classList.add('reduce-motion');
    rerender(<NotificationBell unread={4} />);
    expect(animate).not.toHaveBeenCalled();
    expect(dot.isConnected).toBe(true);
  });

  it('shows the unread number squared off, capped at 99+', () => {
    const { container, rerender } = render(<UnreadCountChip count={3} />);
    expect(container.querySelector('[data-count-badge]')).toHaveTextContent('3');
    expect(container.querySelector('[data-count-badge]')?.className).not.toContain('rounded-full');
    rerender(<UnreadCountChip count={140} />);
    expect(container.querySelector('[data-count-badge]')).toHaveTextContent('99+');
    rerender(<UnreadCountChip count={0} />);
    expect(container.querySelector('[data-count-badge]')).toBeNull();
  });
});
