import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useHoldDragClear } from './use-hold-drag-clear';

const onClear = vi.fn();
const openMenu = vi.fn();
let defer: (open: () => void) => boolean;

function Chat() {
  const ref = useRef<HTMLDivElement>(null);
  defer = useHoldDragClear(ref, onClear);
  return <div ref={ref} data-testid="chat" />;
}

function touch(el: Element, type: string, y: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const points = type === 'touchend' ? [] : [{ identifier: 1, clientX: 50, clientY: y }];
  Object.assign(event, { touches: points, targetTouches: points, changedTouches: [{ identifier: 1, clientX: 50, clientY: y }] });
  act(() => { el.dispatchEvent(event); });
}
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

function chat() {
  const el = render(<Chat />).getByTestId('chat');
  el.getBoundingClientRect = () => ({ top: 400, left: 0, width: 300, height: 300, bottom: 700, right: 300, x: 0, y: 400, toJSON: () => null });
  return el;
}

beforeEach(() => { vi.useFakeTimers(); onClear.mockClear(); openMenu.mockClear(); });
afterEach(() => vi.useRealTimers());

it('clears after a still hold near the top and a drag', () => {
  const el = chat();
  touch(el, 'touchstart', 420);
  wait(320);
  touch(el, 'touchmove', 440);
  expect(onClear).not.toHaveBeenCalled();
  touch(el, 'touchmove', 470);
  touch(el, 'touchmove', 520);
  expect(onClear).toHaveBeenCalledTimes(1);
});

it('leaves a scroll alone, even a slow one that starts at the top', () => {
  const el = chat();
  touch(el, 'touchstart', 420);
  wait(100);
  touch(el, 'touchmove', 435);
  wait(500);
  touch(el, 'touchmove', 560);
  touch(el, 'touchend', 560);
  expect(onClear).not.toHaveBeenCalled();
});

it('does nothing lower down the chat', () => {
  const el = chat();
  touch(el, 'touchstart', 600);
  wait(400);
  expect(defer(openMenu)).toBe(false);
  touch(el, 'touchmove', 680);
  expect(onClear).not.toHaveBeenCalled();
});

it('opens a held line when the finger lifts without a drag', () => {
  const el = chat();
  touch(el, 'touchstart', 420);
  wait(400);
  expect(defer(openMenu)).toBe(true);
  expect(openMenu).not.toHaveBeenCalled();
  touch(el, 'touchend', 420);
  wait(100);
  expect(openMenu).toHaveBeenCalledTimes(1);
  expect(onClear).not.toHaveBeenCalled();
});
