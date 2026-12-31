import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dropStreet, parkStreet, roomFor, streetParked, takeStreet } from '@/components/app/arcade/street/parked';
import type { Street } from '@/components/app/arcade/street/world';

let lose: () => void;
const street = (rests = true) => ({ rest: vi.fn((lost: () => void) => { lose = lost; return rests; }), close: vi.fn() }) as unknown as Street;
const device = (memory: number | undefined, mouse: boolean) => {
  Object.defineProperty(navigator, 'deviceMemory', { value: memory, configurable: true });
  vi.stubGlobal('matchMedia', () => ({ matches: mouse }));
};

beforeEach(() => { vi.useFakeTimers(); window.history.replaceState(null, '', '/arcade/tide-crown'); });
afterEach(() => { dropStreet(); vi.useRealTimers(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'deviceMemory'); });

it('hands the same street back once', () => {
  const one = street();
  expect(parkStreet(one, 'a')).toBe(true);
  expect(streetParked('a')).toBe(true);
  expect(takeStreet('a')).toBe(one);
  expect(takeStreet('a')).toBeNull();
  expect(one.close).not.toHaveBeenCalled();
});

it('lets go of a street for other games, and of one that is not finished', () => {
  const one = street();
  parkStreet(one, 'a');
  expect(takeStreet('b')).toBeNull();
  expect(one.close).toHaveBeenCalledTimes(1);
  expect(parkStreet(street(false), 'a')).toBe(false);
  expect(streetParked('a')).toBe(false);
});

it('lets go when the graphics card is taken away', () => {
  const one = street();
  parkStreet(one, 'a');
  lose();
  expect(one.close).toHaveBeenCalledTimes(1);
  expect(streetParked('a')).toBe(false);
});

it('stays through a long game and lets go once somebody is elsewhere in Riftn', () => {
  const one = street();
  parkStreet(one, 'a');
  vi.advanceTimersByTime(3 * 3600_000);
  expect(streetParked('a')).toBe(true);
  window.history.replaceState(null, '', '/app');
  vi.advanceTimersByTime(15_000);
  expect(one.close).toHaveBeenCalledTimes(1);
});

it('keeps the street only next to a game that leaves room for it', () => {
  device(2, false);
  expect(roomFor(4)).toBe(false);
  device(4, false);
  expect([4, 8].map(roomFor)).toEqual([true, false]);
  device(8, false);
  expect([4, 8, 16].map(roomFor)).toEqual([true, true, false]);
  // An iPhone does not say.
  device(undefined, false);
  expect([4, 8].map(roomFor)).toEqual([true, false]);
  device(undefined, true);
  expect([4, 8, 16].map(roomFor)).toEqual([true, true, true]);
});
