import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { saidSince } from '@/components/app/live/LiveChatAwayTab';
import { useSwipeAway } from './use-swipe-away';
import { useSwipeReply } from './use-swipe-reply';

const onAway = vi.fn();
const onReply = vi.fn();

function Line() {
  const ref = useRef<HTMLDivElement>(null);
  useSwipeReply(ref, onReply);
  return <div ref={ref} data-swipe-reply="" data-testid="line" />;
}
function Chat() {
  const ref = useRef<HTMLDivElement>(null);
  useSwipeAway(ref, onAway);
  return <div ref={ref} data-swipe-away="" data-testid="chat"><Line /><p data-testid="joined" /></div>;
}

function swipe(el: Element, dx: number, dy = 0) {
  const send = (type: string, x: number, y: number) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { touches: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
    act(() => { el.dispatchEvent(event); });
  };
  send('touchstart', 300, 500);
  for (let i = 1; i <= 10; i++) send('touchmove', 300 + (dx * i) / 10, 500 + (dy * i) / 10);
  send('touchend', 0, 0);
}

beforeEach(() => { onAway.mockClear(); onReply.mockClear(); render(<Chat />); });

it('replies on a short swipe and leaves the chat where it is', () => {
  swipe(screen.getByTestId('line'), -90);
  expect(onReply).toHaveBeenCalledTimes(1);
  expect(onAway).not.toHaveBeenCalled();
  expect(screen.getByTestId('chat').style.transform).toBe('');
});

it('puts the chat away on a long swipe, without replying', () => {
  swipe(screen.getByTestId('line'), -170);
  expect(onAway).toHaveBeenCalledTimes(1);
  expect(onReply).not.toHaveBeenCalled();
});

it('works from a line that cannot be answered', () => {
  swipe(screen.getByTestId('joined'), -170);
  expect(onAway).toHaveBeenCalledTimes(1);
});

it('leaves scrolling and the swipe back alone', () => {
  swipe(screen.getByTestId('line'), -60, 300);
  swipe(screen.getByTestId('line'), 200);
  expect(onAway).not.toHaveBeenCalled();
  expect(onReply).not.toHaveBeenCalled();
});

it('counts only what other people said since', () => {
  const lines = [{ id: 'a' }, { id: 'b' }, { id: 'c', message_type: 'system' }, { id: 'd' }, { id: 'me' }];
  expect(saidSince(lines, 'b', (line) => line.id === 'me')).toBe(1);
  expect(saidSince(lines, 'me', () => false)).toBe(0);
});
