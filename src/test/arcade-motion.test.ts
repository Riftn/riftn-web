import { afterEach, expect, it, vi } from 'vitest';
import { streetFrame, waitForStreetPrograms } from '@/components/app/arcade/street/frame';
import { chooseMotion, wantsMotion } from '@/components/app/arcade/arcade-view';
import { lightsDone, lightStreet, powerUp } from '@/components/app/arcade/street-lights';
import { streetPower } from '@/components/app/arcade/street/power';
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
  expect(powerUp.cabinet(4, true) + powerUp.warm).toBeLessThanOrEqual(hall);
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
  device(false);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  lightStreet(document.createElement('div'));
  now.mockReturnValue(5200);
  const early = document.createElement('div');
  lightStreet(early);
  expect(nightStart()).toBe(200);
  expect(early.querySelectorAll('canvas')).toHaveLength(1);
  expect(early.querySelectorAll('[data-street-lamps]')).toHaveLength(1);
  // No outline of a street that is not there yet.
  expect(early.querySelectorAll('img, [style*="clip-path"]')).toHaveLength(0);
  lightsDone();
  expect(nightStart()).toBeUndefined();
});

it('switches the machines on one after the other and the square last', () => {
  const power = streetPower(false);
  expect(power.tick(1000, false)).toBe(false);
  expect([power.machine(0), power.machine(1), power.hall()]).toEqual([0, 0, 0]);
  power.tick(1000 + powerUp.cabinet(0, false) + powerUp.warm, false);
  expect(power.machine(0)).toBe(1);
  expect(power.machine(1)).toBeLessThan(1);
  expect(power.machine(2)).toBe(0);
  power.tick(1000 + powerUp.hall, false);
  // The rows further down share the last switch.
  expect(power.machine(17)).toBe(power.machine(9));
  expect(power.machine(9)).toBe(1);
  expect(power.hall()).toBe(0);
  expect(power.tick(1000 + powerUp.end, false)).toBe(true);
  expect(power.hall()).toBe(1);
});

it('brings every light up together, without a jump, for somebody who walks at once', () => {
  const power = streetPower(false);
  power.tick(1000, false);
  power.tick(1600, false);
  const before = power.machine(0);
  expect(before).toBeGreaterThan(0);
  power.tick(1616, true);
  expect(power.machine(0)).toBe(before);
  power.tick(1746, true);
  expect(power.hall()).toBeCloseTo(.5);
  expect(power.tick(1876, true)).toBe(true);
});

it('is lit from the start where nothing may move, and lends its light to a picture taken in the dark', () => {
  expect(streetPower(true).tick(0, false)).toBe(true);
  expect(streetPower(true).machine(3)).toBe(1);
  const power = streetPower(false);
  let seen = 0;
  power.lit(() => { seen = power.hall(); });
  expect([seen, power.hall()]).toEqual([1, 0]);
});
