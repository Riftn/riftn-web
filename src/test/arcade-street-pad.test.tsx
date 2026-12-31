import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StreetLook, StreetPad } from '@/components/app/arcade/StreetPad';
import { floorSpeed, floorTravel, lookAt, pinchTouches, sameFloorTap, waysAt } from '@/components/app/arcade/pad-ways';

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
  expect(look).toHaveBeenLastCalledWith(.4, 0);
  touch(turn, 'pointerup', 3);
  expect(look).toHaveBeenCalledTimes(1);
  touch(turn, 'pointermove', 2, 70, 0);
  expect(look).toHaveBeenLastCalledWith(0, -.4);
  touch(turn, 'pointerup', 2);
  expect(look).toHaveBeenLastCalledWith(0, 0);
  vi.advanceTimersByTime(1300);
  expect(hold).toHaveBeenLastCalledWith('run', true);
  touch(walk, 'pointerup', 1);
  expect(hold).toHaveBeenLastCalledWith('run', false);
  for (const event of ['pointercancel', 'lostpointercapture', 'blur']) {
    touch(turn, 'pointerdown', 4, 0, 70);
    expect(look).toHaveBeenLastCalledWith(-.4, 0);
    if (event === 'blur') fireEvent(window, new Event(event));
    else touch(turn, event, 4);
    expect(look).toHaveBeenLastCalledWith(0, 0);
  }
  touch(turn, 'pointerdown', 5, 70, 1);
  unmount();
  expect(look).toHaveBeenLastCalledWith(0, 0);
});

it('requires nearby taps in the same input mode and keeps the fast travel speed', () => {
  const click = { pointerType: 'mouse', timeStamp: 100, clientX: 75, clientY: 210 };
  const again = { ...click, timeStamp: 350, clientX: 79 };
  expect(sameFloorTap(click, again)).toBe(true);
  expect(sameFloorTap(click, { ...again, timeStamp: 520 })).toBe(false);
  expect(sameFloorTap(click, { ...again, clientX: 95 })).toBe(false);
  expect(sameFloorTap(click, { ...again, pointerType: 'touch' })).toBe(false);
  expect(sameFloorTap({ ...click, pointerType: 'touch' }, { ...again, pointerType: 'touch', clientX: 95 })).toBe(true);
  expect(floorSpeed(40)).toBe(30);
  expect(floorSpeed(1)).toBeCloseTo(4.8);
});

it.each(['mouse', 'touch'])('moves only on a pair of %s taps and stops without coasting', pointerType => {
  const me = { ahead: 0, aside: 0, push: 0 };
  const trip = floorTravel(me);
  const tap = (timeStamp: number, x = 70) => trip.tap({ pointerType, timeStamp, clientX: x, clientY: 210 }, { x, z: -45 });
  expect(tap(10)).toBe(false);
  expect(trip.target).toBeNull();
  expect(tap(500)).toBe(false);
  expect(tap(600, 150)).toBe(false);
  expect(tap(690, 152)).toBe(true);
  expect(trip.target).toMatchObject({ x: 152, z: -45 });
  expect(tap(750, 151)).toBe(false);
  expect(trip.target?.x).toBe(152);
  Object.assign(me, { ahead: 24, aside: 7, push: 1 });
  trip.stop();
  expect(trip.target).toBeNull();
  expect(me).toEqual({ ahead: 0, aside: 0, push: 0 });
  expect(tap(810, 152)).toBe(false);
  trip.forgetTap();
  expect(tap(930, 151)).toBe(false);
  me.ahead = 3;
  trip.stop();
  expect(me.ahead).toBe(3);
});

it('walks on when two fingers part, back when they close, and rests until both are up', () => {
  const pinch = pinchTouches();
  pinch.press(1, 100, 300);
  expect(pinch.move(1, 100, 340)).toBe(0);
  expect(pinch.on).toBe(false);
  pinch.press(2, 200, 340);
  expect(pinch.on).toBe(true);
  expect(pinch.move(2, 205, 340)).toBe(0);
  expect(pinch.move(2, 240, 340)).toBe(40);
  expect(pinch.move(1, 130, 340)).toBe(-30);
  pinch.press(3, 0, 0);
  expect(pinch.move(3, 50, 50)).toBe(0);
  pinch.lift(2);
  expect(pinch.on).toBe(true);
  expect(pinch.move(1, 10, 340)).toBe(0);
  pinch.lift(1);
  expect(pinch.on).toBe(false);
});
