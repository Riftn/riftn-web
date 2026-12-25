import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSceneClock } from './raf-throttle';
import { isSceneResting, subscribeSceneRest } from './scene-rest';

const touch = (type: string, fingers: number) => {
  const event = new Event(type);
  Object.defineProperty(event, 'touches', { value: Array(fingers).fill({}) });
  window.dispatchEvent(event);
};
const scroll = () => window.dispatchEvent(new Event('scroll'));
let stop: (() => void) | undefined;
const watch = (phone = true) => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: phone })));
  const heard: boolean[] = [];
  stop = subscribeSceneRest(resting => heard.push(resting));
  return heard;
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { stop?.(); stop = undefined; vi.useRealTimers(); vi.unstubAllGlobals(); });

it('rests from the first movement until the glide after the finger has ended', () => {
  const heard = watch();
  touch('touchstart', 1);
  expect(isSceneResting()).toBe(false);
  scroll();
  expect(isSceneResting()).toBe(true);
  touch('touchend', 0);
  for (let frame = 0; frame < 60; frame += 1) { vi.advanceTimersByTime(16); scroll(); }
  expect(heard).toEqual([true]);
  vi.advanceTimersByTime(250);
  expect(heard).toEqual([true, false]);
});

it('ignores a tap, and scrolling no finger started', () => {
  const heard = watch();
  scroll();
  touch('touchstart', 1);
  touch('touchend', 0);
  vi.advanceTimersByTime(250);
  scroll();
  expect(heard).toEqual([]);
});

it('rests again when a finger that held the page still moves on', () => {
  const heard = watch();
  touch('touchstart', 1);
  scroll();
  vi.advanceTimersByTime(250);
  scroll();
  expect(heard).toEqual([true, false, true]);
});

it('leaves computers alone', () => {
  const heard = watch(false);
  touch('touchstart', 1);
  scroll();
  expect(heard).toEqual([]);
});

it('keeps a scene where it was while it rested', () => {
  const clock = createSceneClock();
  expect(clock.tick(5_000)).toBe(0);
  expect(clock.tick(5_016)).toBeCloseTo(0.016);
  expect(clock.tick(9_000)).toBeCloseTo(0.116);
  expect(clock.time).toBeCloseTo(0.116);
});
