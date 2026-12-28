import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Hls from 'hls.js';
import { createTimeshiftControl, freshTimeshift, type TimeshiftPlayer } from './timeshift-control';

const sent: number[] = [];
vi.mock('./rewind', () => ({
  liveEdgeOf: () => 600,
  seekStartOf: () => 0,
  seekLive: (_: unknown, video: { currentTime: number; seeking: boolean }, time: number) => {
    sent.push(Math.round(time));
    video.currentTime = time;
    video.seeking = true;
    return time;
  },
}));

function setup(transport: 'whep' | 'hls') {
  const video = {
    srcObject: transport === 'whep' ? {} : null, currentTime: 600, paused: false, seeking: false, readyState: 4, videoWidth: 1080,
  } as unknown as HTMLVideoElement & { srcObject: unknown; currentTime: number; seeking: boolean };
  const now = { transport };
  const player = {
    state: { current: freshTimeshift() },
    video: () => video,
    hls: () => ({}) as Hls,
    transport: () => now.transport,
    wanted: () => true,
    windowSec: () => 180,
    toHls: vi.fn(() => { now.transport = 'hls'; }),
    play: vi.fn(),
    togglePlay: vi.fn(),
    prepare: vi.fn(),
    lookAt: vi.fn(),
    rejoinWhep: vi.fn(async (_signal: AbortSignal) => undefined),
  } satisfies TimeshiftPlayer;
  const land = () => { video.seeking = false; control.settle(); };
  const control = createTimeshiftControl(player);
  return { control, player, video, now, land };
}

describe('moving through a live', () => {
  beforeEach(() => {
    sent.length = 0;
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => vi.useRealTimers());

  it('stays on the picked place while its picture loads', () => {
    const { control, land } = setup('hls');
    const heard = vi.fn();
    control.subscribe(heard);
    control.seek(0.5);
    expect(heard).toHaveBeenCalled();
    expect(control.snapshot()).toMatchObject({ behind: 90, ratio: 0.5, loading: true });
    land();
    expect(control.snapshot()).toMatchObject({ behind: 90 });
    expect(control.snapshot()!.loading).toBeUndefined();
  });

  it('makes one trip of quick presses, to the last of them', () => {
    const { control } = setup('hls');
    control.seek(0.9);
    vi.advanceTimersByTime(80);
    control.seek(0.2);
    vi.advanceTimersByTime(80);
    control.seek(0.5);
    expect(sent).toEqual([582]);
    vi.advanceTimersByTime(300);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toBeCloseTo(510, -1);
  });

  it('counts a second jump from where the first is headed', () => {
    const { control } = setup('hls');
    expect(control.jump(-10)).toBe(true);
    expect(control.jump(-10)).toBe(true);
    expect(control.snapshot()!.behind).toBeCloseTo(20, 0);
    expect(control.jump(10)).toBe(true);
    expect(control.snapshot()!.behind).toBeCloseTo(10, 0);
  });

  it('is at live while the live is still opening, not minutes behind', () => {
    const { control, video } = setup('hls');
    Object.assign(video, { currentTime: 0, readyState: 1 });
    expect(control.snapshot()).toMatchObject({ behind: 0, ratio: 1 });
    // A jump made now counts from live as well.
    control.jump(-10);
    expect(control.snapshot()).toMatchObject({ behind: 10, loading: true });
  });

  it('has nowhere to go forward from live', () => {
    const { control } = setup('hls');
    expect(control.jump(10)).toBe(false);
  });

  it('leaves WebRTC once, and opens HLS on the newest pick', () => {
    const { control, player, video } = setup('whep');
    control.seek(0.5);
    expect(player.toHls).toHaveBeenCalledOnce();
    control.seek(0.25);
    vi.advanceTimersByTime(300);
    expect(player.toHls).toHaveBeenCalledOnce();
    expect(control.snapshot()).toMatchObject({ loading: true });
    video.srcObject = null;
    expect(control.takeMoment({} as Hls)).toBeCloseTo(600 - 135, 0);
    expect(player.state.current).toMatchObject({ active: true, fromWhep: true, resume: null });
  });

  it('answers back to live from HLS, then rejoins WebRTC behind it', () => {
    const { control, player, video, land } = setup('whep');
    control.seek(0.5);
    video.srcObject = null;
    control.takeMoment({} as Hls);
    video.currentTime = 510;
    land();
    control.goLive();
    expect(sent.at(-1)).toBe(600);
    expect(control.snapshot()).toMatchObject({ behind: 0, ratio: 1, loading: true });
    expect(player.rejoinWhep).toHaveBeenCalledOnce();
    land();
    expect(control.snapshot()!.loading).toBeUndefined();
    // Looking back again calls the rejoin off.
    control.seek(0.5);
    expect(player.rejoinWhep.mock.calls[0][0].aborted).toBe(true);
  });

  it('stops saying it is loading when the picture never comes', () => {
    const { control } = setup('hls');
    control.seek(0.5);
    vi.advanceTimersByTime(16_000);
    expect(control.snapshot()!.loading).toBeUndefined();
  });
});
