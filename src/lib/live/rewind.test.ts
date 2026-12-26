import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Hls from 'hls.js';
import type { Events } from 'hls.js';
import { openLiveAt, pieceStartAt, seekLive } from './rewind';

vi.mock('./pieces-ahead', () => ({ fetchPiecesAhead: vi.fn() }));
vi.mock('./early-picture', () => ({ showEarly: vi.fn() }));

const piece = (start: number, duration = 2, gap = false) => ({ start, duration, gap });
const details = { fragments: [piece(0, 2, true), piece(2, 2, true), piece(4), piece(6), piece(8)] } as never;

function player(held: [number, number][] = [], readyState = 4) {
  const calls: string[] = [];
  const video = {
    readyState,
    buffered: { length: held.length, start: (i: number) => held[i][0], end: (i: number) => held[i][1] },
    set currentTime(time: number) { calls.push(`seek ${time.toFixed(2)}`); },
  } as unknown as HTMLVideoElement;
  const handlers = new Map<string, () => void>();
  const hls = {
    latestLevelDetails: details,
    stopLoad: () => calls.push('stop'),
    startLoad: (at: number, skip?: boolean) => calls.push(`load ${at.toFixed(2)}${skip ? ' here' : ''}`),
    attachMedia: () => calls.push('attach'),
    once: (event: string, handler: () => void) => handlers.set(event, handler),
  } as unknown as Hls & { latestLevelDetails: unknown };
  return { calls, video, hls, handlers };
}

const EVENTS = { LEVEL_LOADED: 'level', AUDIO_TRACK_LOADED: 'audio' } as unknown as typeof Events;

describe('moving through a live', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts on the piece that holds the moment, past the empty ones', () => {
    expect(pieceStartAt(details, 7.4)).toBeCloseTo(6.05);
    expect(pieceStartAt(details, 1)).toBeCloseTo(4.05);
    expect(pieceStartAt(details, 99)).toBeCloseTo(8.05);
    expect(pieceStartAt(null, 5)).toBe(5);
  });

  it('plays what is already here at once', () => {
    const { calls, video, hls } = player([[0, 9]]);
    expect(seekLive(hls, video, 7.4)).toBe(7.4);
    expect(calls).toEqual(['seek 7.40']);
  });

  it('drops the download on its way before it goes somewhere new', () => {
    const { calls, video, hls } = player([[8, 10]]);
    expect(seekLive(hls, video, 5.5)).toBeCloseTo(4.05);
    expect(calls).toEqual(['stop', 'seek 4.05', 'load 4.05 here']);
  });

  it('leaves placing an empty element to hls.js', () => {
    const { calls, video, hls } = player([], 0);
    seekLive(hls, video, 5.5);
    expect(calls).toEqual(['stop', 'load 4.05']);
  });

  it('opens on the picked moment instead of on live', () => {
    const { calls, video, hls, handlers } = player();
    (hls as { latestLevelDetails: unknown }).latestLevelDetails = null;
    let moment = 5.5;
    openLiveAt(hls, EVENTS, video, () => moment, () => calls.push('open'));
    expect(calls).toEqual([]);
    // Moved on while the playlist was loading: the newer place counts.
    moment = 7;
    (hls as { latestLevelDetails: unknown }).latestLevelDetails = details;
    handlers.get('level')!();
    expect(calls).toEqual(['load 6.05', 'attach', 'open']);
  });

  it('opens on live when there is no moment left to open on', () => {
    const { calls, video, hls } = player();
    openLiveAt(hls, EVENTS, video, () => null, () => calls.push('open'));
    expect(calls).toEqual(['attach', 'open']);
  });
});
