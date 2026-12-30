import { afterEach, expect, it, vi } from 'vitest';
import { portalFrame, REACH, streetFrame, waitForStreetPrograms } from '@/components/app/arcade/street/frame';
import { chooseMotion, wantsMotion } from '@/components/app/arcade/arcade-view';
import { lightsDone, lightStreet, powerUp, rowsPainted, uncoverStreet } from '@/components/app/arcade/street-lights';
import { entranceLift, moonPosition, nightStart, skyWidth } from '@/components/app/arcade/street/moonlight';

const device = (mouse: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: mouse, media: query }) as MediaQueryList);
afterEach(() => { lightsDone(); vi.restoreAllMocks(); localStorage.clear(); });

it('reaches Home in one camera move without crossing into a poster', () => {
  for (const ms of [0, REACH * .8, REACH - 1]) {
    expect(portalFrame(ms, true)).toEqual({ rush: null, done: false });
  }
  for (const ms of [REACH, REACH + 1200]) {
    expect(portalFrame(ms, true)).toEqual({ rush: null, done: true });
  }
  expect(portalFrame(REACH, false).rush).toBeGreaterThan(0);
  expect(portalFrame(REACH, false).done).toBe(false);
  expect(portalFrame(REACH * .72 + 780, false)).toEqual({ rush: 1, done: true });
});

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

it('stops checking a compiling program when its street closes between frames', async () => {
  const isReady = vi.fn().mockReturnValueOnce(false).mockImplementation(() => { throw new Error('disposed'); });
  let closed = false;
  const frame = vi.spyOn(window, 'requestAnimationFrame').mockImplementationOnce(callback => {
    closed = true;
    callback(10);
    return 1;
  });
  await waitForStreetPrograms([{ isReady }], () => closed);
  expect(isReady).toHaveBeenCalledOnce();
  expect(frame).toHaveBeenCalledOnce();
});

it('waits for a late shader without requiring a readiness method on every program', async () => {
  const isReady = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementationOnce(callback => { callback(10); return 1; });
  await waitForStreetPrograms([{}, { isReady }], () => false);
  expect(isReady).toHaveBeenCalledTimes(2);
});

it('waits for the first draw without blocking or stacking frames on a busy GPU', () => {
  const sync = {};
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 2,
    fenceSync: vi.fn(() => sync),
    clientWaitSync: vi.fn().mockReturnValueOnce(2).mockReturnValueOnce(3),
    deleteSync: vi.fn(),
  };
  const frame = streetFrame(gl as unknown as WebGL2RenderingContext);
  expect(frame.painted()).toBe(true);
  frame.sent();
  expect(frame.painted()).toBe(false);
  expect(gl.clientWaitSync).toHaveBeenCalledWith(sync, 0, 0);
  frame.sent();
  expect(gl.fenceSync).toHaveBeenCalledTimes(1);
  expect(frame.painted()).toBe(true);
  expect(gl.deleteSync).toHaveBeenCalledWith(sync);
  frame.sent();
  frame.clear();
  expect(gl.deleteSync).toHaveBeenCalledTimes(2);
  expect(frame.painted()).toBe(true);
});

it('can present the street if the browser supplies no fence', () => {
  const frame = streetFrame({ fenceSync: () => null } as unknown as WebGL2RenderingContext);
  frame.sent();
  expect(frame.painted()).toBe(true);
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

it('keeps the boot sky on one clock while a slow renderer prepares the first frame', () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(200);
  const media = device(false);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  lightStreet(document.createElement('div'));
  now.mockReturnValue(5200);
  const early = document.createElement('div');
  lightStreet(early);
  expect(nightStart()).toBe(200);
  expect(early.querySelectorAll('img')).toHaveLength(1);
  expect(Number(early.querySelector('img')?.style.opacity)).toBe(.075);
  expect(early.querySelector('img')?.style.maskImage).toContain('transparent');
  expect(early.querySelectorAll('div[style*="clip-path"]')).toHaveLength(11);
  expect(early.querySelector('[data-cabinet]')).toBeNull();
  media.mockImplementation((query) => ({ matches: query.includes('reduced-motion'), media: query }) as MediaQueryList);
  expect(uncoverStreet(early)).toBe(0);
  lightsDone();
  expect(nightStart()).toBeUndefined();
});

it.each([false, true])('uncovers the playable canvas once, with one continuous hall fade (portrait %s)', portrait => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    matches: portrait ? query.includes('aspect-ratio') : query.includes('pointer: fine') || query.includes('reduced-motion'),
    media: query,
  }) as MediaQueryList);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  const glow = { pause: vi.fn(), play: vi.fn(), currentTime: 0, onfinish: null as (() => void) | null };
  const animate = vi.fn();
  animate.mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute('data-hall') ? glow : undefined;
  });
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });
  try {
    const world = document.createElement('div');
    Object.defineProperties(world, { clientWidth: { value: portrait ? 360 : 1440 }, clientHeight: { value: 800 } });
    const canvas = world.appendChild(document.createElement('canvas'));
    const now = vi.spyOn(performance, 'now').mockReturnValue(100);
    lightStreet(document.createElement('div'));
    now.mockReturnValue(6100);
    const finished = vi.fn();
    const duration = uncoverStreet(world, finished);
    expect(duration).toBeGreaterThan(0);
    expect(world.firstChild).toBe(canvas);
    expect(world.querySelectorAll('img, [data-bulb], [data-strand]')).toHaveLength(0);
    expect(world.querySelectorAll('[data-cabinet]')).toHaveLength(10);
    const hall = world.querySelectorAll('[data-hall]');
    expect(hall).toHaveLength(1);
    expect(animate.mock.contexts.filter(part => part === hall[0])).toHaveLength(1);
    const call = animate.mock.calls[animate.mock.contexts.indexOf(hall[0])];
    expect(call[0]).toEqual([{ opacity: .94 }, { opacity: 0 }]);
    expect(call[1]).toMatchObject({ duration: powerUp.end - powerUp.hall, easing: 'ease-in-out', fill: 'both' });
    expect(call[1].delay + call[1].duration).toBe(duration);
    const first = animate.mock.calls[animate.mock.contexts.indexOf(world.querySelector('[data-cabinet="0"]'))];
    expect(first[1].delay).toBeGreaterThan(0);
    expect(first[1].delay).toBeLessThan(call[1].delay);
    expect(glow.pause).toHaveBeenCalledOnce();
    const wait = portrait ? duration + 300 : 500;
    now.mockReturnValue(6100 + wait);
    expect(glow.play).not.toHaveBeenCalled();
    rowsPainted(world);
    rowsPainted(world);
    expect(glow.play).toHaveBeenCalledOnce();
    expect(glow.currentTime).toBe(Math.min(wait, Number(call[1].delay)));
    expect(finished).not.toHaveBeenCalled();
    glow.onfinish?.();
    expect(finished).toHaveBeenCalledOnce();
    chooseMotion(false);
    if (!portrait) expect(uncoverStreet(document.createElement('div'))).toBe(0);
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
    expect(uncoverStreet(box)).toBe(0);
  } finally {
    history.replaceState(null, '', route);
  }
});
