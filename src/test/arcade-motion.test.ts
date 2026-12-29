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

it('lights both rows and every strand before the whole hall glows', () => {
  const cabinets = [0, 1, 2, 3, 4].flatMap(row => [powerUp.cabinet(row, false), powerUp.cabinet(row, true)]);
  const { hall, end } = powerUp;
  const sequence = [...cabinets, hall, end];
  expect(cabinets[0]).toBe(500);
  expect(sequence.every((at, i) => !i || at > sequence[i - 1])).toBe(true);
  expect(powerUp.strand(0, 0)).toBeGreaterThanOrEqual(powerUp.cabinet(4, true) + 110);
  for (const row of [0, 1, 2, 3]) {
    if (row) expect(powerUp.strand(row, 0)).toBeGreaterThan(powerUp.strand(row - 1, .5));
    expect(powerUp.strand(row, 0)).toBe(powerUp.strand(row, 1));
    expect(powerUp.strand(row, 0)).toBeGreaterThan(powerUp.cabinet(row, true));
    expect(powerUp.strand(row, .5)).toBeGreaterThan(powerUp.strand(row, 0));
    expect(powerUp.strand(row, .5) + 65).toBeLessThan(hall);
  }
  expect(end).toBe(2800);
  expect(end - hall).toBeGreaterThanOrEqual(500);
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
    const games = ['smashed', 'last-chad-standing', 'barca', 'hq'].map(id => ({ id, title: id, art: '/arcade/' + id + '.webp' }));
    lightStreet(opening, false, games);
    const signs = opening.querySelectorAll('img[src^="/arcade/signs/"]');
    expect(Array.from(signs, node => node.getAttribute('src'))).toEqual(games.map(game => '/arcade/signs/' + game.id + '.svg'));
    expect(opening.textContent).toBe('');
    expect(opening.innerHTML).toContain('/arcade/smashed.webp');
    signs[0].dispatchEvent(new Event('error'));
    expect(opening.textContent).toBe('smashed');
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

it.each([false, true])('fades in the entire hall once and keeps the sign art through handoff (portrait %s)', portrait => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    matches: portrait && query.includes('aspect-ratio'), media: query,
  }) as MediaQueryList);
  const now = vi.spyOn(performance, 'now').mockReturnValue(200);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  const animate = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
  try {
    const start = document.createElement('div');
    lightStreet(start);
    const hall = start.querySelectorAll('img[data-hall]');
    expect(hall).toHaveLength(1);
    expect(animate.mock.contexts.filter(part => part === hall[0])).toHaveLength(1);
    const call = animate.mock.calls[animate.mock.contexts.indexOf(hall[0])];
    expect(call[0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(call[1]).toMatchObject({ delay: powerUp.hall, duration: powerUp.end - powerUp.hall, easing: 'ease-in-out', fill: 'both' });
    expect(start.querySelector('img[src="/arcade/signs/smashed.svg"]')).not.toBeNull();
    expect(start.querySelector('img[src="/arcade/signs/last-chad-standing.svg"]')).not.toBeNull();
    now.mockReturnValue(200 + powerUp.hall + 180);
    const resumed = document.createElement('div');
    lightStreet(resumed, true, [{ id: 'home-for-christmas', title: 'Home for Christmas', art: '/arcade/home-for-christmas-2.webp' }]);
    const index = animate.mock.contexts.indexOf(resumed.querySelector('img[data-hall]'));
    expect(animate.mock.calls[index][1].delay).toBe(-180);
    expect(resumed.querySelector('img[src="/arcade/signs/home-for-christmas.svg"]')).not.toBeNull();
    expect(resumed.innerHTML).not.toContain('smashed');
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
