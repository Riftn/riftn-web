import { afterEach, expect, it, vi } from 'vitest';
import { chooseMotion, wantsMotion } from '@/components/app/arcade/arcade-view';
import { lightsDone, lightStreet, powerUp, remainingLightTime } from '@/components/app/arcade/street-lights';
import { entranceLift, moonPosition, nightStart, skyWidth } from '@/components/app/arcade/street/moonlight';

const device = (mouse: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: mouse, media: query }) as MediaQueryList);
afterEach(() => { lightsDone(); vi.restoreAllMocks(); localStorage.clear(); });

it('moves on a computer and rests on a phone, until somebody says otherwise', () => {
  device(true);
  expect(wantsMotion()).toBe(true);
  chooseMotion(false);
  expect(wantsMotion()).toBe(false);
  localStorage.clear();
  device(false);
  expect(wantsMotion()).toBe(false);
  chooseMotion(true);
  expect(wantsMotion()).toBe(true);
});

it('starts on the left, lights both rows towards the square, then brings the gold reflection back', () => {
  const cabinets = [0, 1, 2, 3, 4].flatMap(row => [powerUp.cabinet(row, false), powerUp.cabinet(row, true)]);
  const { clock, windows, door, reflection, end } = powerUp;
  const sequence = [...cabinets, clock, windows, door, reflection, end];
  expect(cabinets[0]).toBe(500);
  expect(sequence.every((at, i) => !i || at > sequence[i - 1])).toBe(true);
  expect(powerUp.strand(0, 0)).toBeGreaterThanOrEqual(powerUp.cabinet(4, true) + 110);
  for (const row of [0, 1, 2, 3]) {
    if (row) expect(powerUp.strand(row, 0)).toBeGreaterThan(powerUp.strand(row - 1, .5));
    expect(powerUp.strand(row, 0)).toBe(powerUp.strand(row, 1));
    expect(powerUp.strand(row, 0)).toBeGreaterThan(powerUp.cabinet(row, true));
    expect(powerUp.strand(row, .5)).toBeGreaterThan(powerUp.strand(row, 0));
    expect(powerUp.strand(row, .5) + 65).toBeLessThan(clock);
  }
  expect(end).toBe(2800);
});

it.each([false, true])('keeps the moon clear of the header and the first strand (portrait %s)', (portrait) => {
  const moon = moonPosition(portrait);
  expect(moon.y - moon.r).toBeGreaterThan(.1);
  expect(Math.abs(moon.x) + moon.r).toBeLessThan(Math.min(portrait ? .2 : .42, skyWidth(portrait) / 2));
  expect(moon.y + moon.r).toBeLessThan(entranceLift(portrait) + (portrait ? .085 : .17));
});

it('carries the same clock through boot and React, and never holds a still visit', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(200);
  const media = device(false);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  lightStreet(document.createElement('div'));
  now.mockReturnValue(1200);
  lightStreet(document.createElement('div'));
  expect(nightStart()).toBe(200);
  expect(remainingLightTime()).toBe(1800);
  media.mockImplementation((query) => ({ matches: query.includes('reduced-motion'), media: query }) as MediaQueryList);
  expect(remainingLightTime()).toBe(0);
  lightsDone();
  expect(nightStart()).toBeUndefined();
});

it('plays the desktop entrance under reduced motion unless the visitor stopped animations', () => {
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: query.includes('reduced-motion') || query.includes('pointer: fine'), media: query,
  }) as MediaQueryList);
  vi.spyOn(performance, 'now').mockReturnValue(200);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: vi.fn() });
  try {
    const opening = document.createElement('div');
    const games = ['First', 'Second', 'Third', 'Fourth'].map(title => ({ title, art: '/arcade/' + title + '.webp' }));
    lightStreet(opening, false, games);
    expect(opening.textContent).toBe('FirstSecondThirdFourth');
    expect(opening.innerHTML).toContain('/arcade/First.webp');
    expect(opening.querySelectorAll('[data-cabinet]')).toHaveLength(10);
    expect(remainingLightTime()).toBe(powerUp.end);
    lightsDone();
    chooseMotion(false);
    const paused = document.createElement('div');
    lightStreet(paused);
    expect(paused.querySelector('[data-cabinet]')).toBeNull();
    expect(remainingLightTime()).toBe(0);
  } finally {
    if (original) Object.defineProperty(HTMLElement.prototype, 'animate', original);
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  }
});

it('never shows the town hall still when the square is excluded', () => {
  const route = location.href;
  try {
    history.replaceState(null, '', '/arcade/street?without=square');
    device(false);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const box = document.createElement('div');
    lightStreet(box);
    expect(box.querySelector('canvas')).not.toBeNull();
    expect(box.innerHTML).not.toContain('street-wide.webp');
    expect(remainingLightTime()).toBe(0);
  } finally {
    history.replaceState(null, '', route);
  }
});
