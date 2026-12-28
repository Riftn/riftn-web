import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StreetPad } from '@/components/app/arcade/StreetPad';
import { waysAt } from '@/components/app/arcade/pad-ways';

beforeEach(() => { vi.useFakeTimers(); HTMLElement.prototype.setPointerCapture = vi.fn(); });
afterEach(() => vi.useRealTimers());

const pad = () => {
  const held = new Set<string>();
  const { container, unmount } = render(<StreetPad hold={(way, down) => { if (down) held.add(way); else held.delete(way); }} />);
  const face = container.querySelector<HTMLElement>('[data-street-pad]')!;
  face.getBoundingClientRect = () => ({ left: 0, top: 0, width: 144, height: 144 }) as DOMRect;
  const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number, pointerId = 1) => {
    const event = new MouseEvent(type.toLowerCase(), { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    fireEvent(face, event);
  };
  return { held, touch, unmount };
};

it('knows the eight ways from the middle of the pad, and rests there', () => {
  expect(waysAt(0, -50, 10)).toEqual(['on']);
  expect(waysAt(40, -40, 10)).toEqual(['on', 'right']);
  expect(waysAt(50, 0, 10)).toEqual(['right']);
  expect(waysAt(0, 50, 10)).toEqual(['back']);
  expect(waysAt(-50, 0, 10)).toEqual(['left']);
  expect(waysAt(-40, -40, 10)).toEqual(['left', 'on']);
  expect(waysAt(3, 3, 10)).toEqual([]);
});

it('follows one thumb, never turns, runs when held, and stops when let go', () => {
  const { held, touch } = pad();
  touch('pointerDown', 72, 20);
  expect([...held]).toEqual(['on']);
  touch('pointerDown', 20, 72, 2);
  expect([...held]).toEqual(['on']);
  touch('pointerMove', 124, 72);
  expect([...held]).toEqual(['right']);
  vi.advanceTimersByTime(1300);
  expect(held.has('run')).toBe(true);
  touch('pointerUp', 124, 72);
  expect(held.size).toBe(0);
});

it('lets go when the page is left with a thumb still down', () => {
  const { held, touch, unmount } = pad();
  touch('pointerDown', 72, 20);
  fireEvent(window, new Event('blur'));
  expect(held.size).toBe(0);
  touch('pointerDown', 72, 20);
  unmount();
  vi.advanceTimersByTime(2000);
  expect(held.size).toBe(0);
});
