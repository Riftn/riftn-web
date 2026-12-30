import { describe, expect, it } from 'vitest';
import { MAX_STALL_MS, watchMeter } from './watch-meter';

describe('watchMeter', () => {
  it('adds up moving time and buffering time apart', () => {
    const m = watchMeter();
    m.playing(0);
    m.stalled(20_000);
    m.playing(22_000);
    m.stalled(40_000);
    m.playing(41_500);
    expect(m.totals(60_000)).toEqual({ watch_ms: 56_500, stall_ms: 3_500, stalls: 2 });
  });

  it('does not count the wait before the first picture as a stall', () => {
    const m = watchMeter();
    m.stalled(0);
    m.playing(4_000);
    expect(m.totals(30_000)).toEqual({ watch_ms: 26_000, stall_ms: 0, stalls: 0 });
  });

  it('leaves out paused and background time', () => {
    const m = watchMeter();
    m.playing(0);
    m.idle(15_000);
    m.stalled(50_000);
    m.playing(60_000);
    expect(m.totals(65_000)).toEqual({ watch_ms: 20_000, stall_ms: 0, stalls: 0 });
  });

  it('caps one freeze, so a broadcast that stopped is not minutes of buffering', () => {
    const m = watchMeter();
    m.playing(0);
    m.stalled(12_000);
    expect(m.totals(500_000)).toEqual({ watch_ms: 12_000, stall_ms: MAX_STALL_MS, stalls: 1 });
  });

  it('reports nothing for a visit of a few seconds', () => {
    const m = watchMeter();
    m.playing(0);
    expect(m.totals(4_000)).toBeNull();
  });

  it('keeps counting when asked for totals twice', () => {
    const m = watchMeter();
    m.playing(0);
    expect(m.totals(12_000)?.watch_ms).toBe(12_000);
    expect(m.totals(20_000)?.watch_ms).toBe(20_000);
  });
});
