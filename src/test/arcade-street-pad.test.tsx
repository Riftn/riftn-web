import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StreetLook, StreetPad } from '@/components/app/arcade/StreetPad';
import { floorSpeed, lookAt, sameFloorTap, waysAt } from '@/components/app/arcade/pad-ways';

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

it('scales the turn rate from rest to the rim and limits diagonal speed', () => {
  expect(lookAt(3, 2, 50)).toEqual([0, 0]);
  expect(lookAt(25, 0, 50)[0]).toBeCloseTo(18 / 43);
  expect(lookAt(-90, -120, 50)).toEqual([-.6, -.8]);
});

it('keeps walking while the right thumb turns, changes pitch, and lifts independently', () => {
  const look = vi.fn(), hold = vi.fn();
  const { container, unmount } = render(<><StreetPad hold={hold} /><StreetLook look={look} /></>);
  const walk = container.querySelector<HTMLElement>('[data-street-pad]')!;
  const turn = container.querySelector<HTMLElement>('[data-street-look]')!;
  const touch = (target: HTMLElement, type: string, id: number, x = 70, y = 70) => {
    target.getBoundingClientRect = () => ({ left: 0, top: 0, width: 140, height: 140 }) as DOMRect;
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(event, 'pointerId', { value: id });
    fireEvent(target, event);
  };
  touch(walk, 'pointerdown', 1, 70, 10);
  touch(turn, 'pointerdown', 2, 135, 70);
  expect(look).toHaveBeenLastCalledWith(1, 0);
  touch(turn, 'pointerup', 3);
  expect(look).toHaveBeenCalledTimes(1);
  touch(turn, 'pointermove', 2, 70, 0);
  expect(look).toHaveBeenLastCalledWith(0, -1);
  touch(turn, 'pointerup', 2);
  expect(look).toHaveBeenLastCalledWith(0, 0);
  vi.advanceTimersByTime(1300);
  expect(hold).toHaveBeenLastCalledWith('run', true);
  touch(walk, 'pointerup', 1);
  expect(hold).toHaveBeenLastCalledWith('run', false);
  for (const event of ['pointercancel', 'lostpointercapture', 'blur']) {
    touch(turn, 'pointerdown', 4, 0, 70);
    expect(look).toHaveBeenLastCalledWith(-1, 0);
    if (event === 'blur') fireEvent(window, new Event(event));
    else touch(turn, event, 4);
    expect(look).toHaveBeenLastCalledWith(0, 0);
  }
  touch(turn, 'pointerdown', 5, 70, 1);
  unmount();
  expect(look).toHaveBeenLastCalledWith(0, 0);
});

it('doubles travel speed on a quick second floor click or tap, with the same slowdown near the target', () => {
  const click = { pointerType: 'mouse', timeStamp: 100, clientX: 75, clientY: 210 };
  const again = { ...click, timeStamp: 350, clientX: 79 };
  expect(sameFloorTap(click, again)).toBe(true);
  expect(sameFloorTap(click, { ...again, timeStamp: 520 })).toBe(false);
  expect(sameFloorTap(click, { ...again, clientX: 95 })).toBe(false);
  expect(sameFloorTap(click, { ...again, pointerType: 'touch' })).toBe(false);
  expect(sameFloorTap({ ...click, pointerType: 'touch' }, { ...again, pointerType: 'touch', clientX: 95 })).toBe(true);
  expect(floorSpeed(40, false)).toBe(15);
  expect(floorSpeed(40, true)).toBe(30);
  expect(floorSpeed(1, true)).toBeCloseTo(4.8);
});
