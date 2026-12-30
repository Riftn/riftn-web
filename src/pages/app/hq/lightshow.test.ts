import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const on = async (day: string) => {
  vi.resetModules(); vi.useFakeTimers({ now: new Date(day), toFake: ['Date'] });
  return import('./lightshow');
};
afterEach(() => { vi.useRealTimers(); vi.resetModules(); });
describe('the party song', () => {
  it('is a Christmas song until 6 January, and both take their turn', async () => {
    const { partySong } = await on('2027-01-06T12:00:00');
    const both = [partySong(0), partySong(60000)];
    expect(new Set(both).size).toBe(2);
    for (const song of both) { expect(song).toContain('/christmas/'); expect(existsSync('public' + song)).toBe(true); }
  });
  it('is the usual one again after that, with its own beat', async () => {
    const { partySong, BEAT, LENGTH } = await on('2027-01-07T12:00:00');
    expect(partySong()).toBe('/sounds/hq/high-voltage.mp3');
    expect(BEAT).toBeCloseTo(60 / 123.75); expect(LENGTH).toBe(13.4);
  });
});
