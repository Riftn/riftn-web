import { describe, expect, it, vi } from 'vitest';
import type Hls from 'hls.js';
import type { HlsConfig } from 'hls.js';
import { keyframeOffsetIn, readLiveStart, startOnKeyframe } from './keyframe-start';
import { setLightChoice } from './light-copy';

const keyframeStartOffset = (text: string) => readLiveStart(text)?.keyframeAt ?? null;

const part = (seconds: number, n: number, key = false) =>
  `#EXT-X-PART:DURATION=${seconds.toFixed(5)},URI="v_part${n}.mp4"${key ? ',INDEPENDENT=YES' : ''}`;

/** Two finished four-second segments and an open one, keyframe at each start. */
const playlist = (open: string[], extra = '') =>
  [
    '#EXTM3U',
    '#EXT-X-VERSION:10',
    '#EXT-X-TARGETDURATION:4',
    '#EXT-X-SERVER-CONTROL:CAN-BLOCK-RELOAD=YES,PART-HOLD-BACK=0.54500,CAN-SKIP-UNTIL=24.00000',
    '#EXT-X-PART-INF:PART-TARGET=0.21800',
    '#EXT-X-MEDIA-SEQUENCE:0',
    extra,
    '#EXT-X-MAP:URI="v_init.mp4"',
    '#EXT-X-GAP',
    '#EXTINF:2.00000,',
    'gap.mp4',
    '#EXTINF:4.00000,',
    'v_seg1.mp4',
    part(0.2, 0, true),
    ...Array.from({ length: 19 }, (_, i) => part(0.2, i + 1)),
    '#EXTINF:4.00000,',
    'v_seg2.mp4',
    ...open,
    '#EXT-X-PRELOAD-HINT:TYPE=PART,URI="v_part99.mp4"',
  ]
    .filter(Boolean)
    .join('\n');

describe('readLiveStart', () => {
  it('points at the keyframe that opens the unfinished segment', () => {
    const open = [part(0.2, 20, true), ...Array.from({ length: 9 }, (_, i) => part(0.2, 21 + i))];
    // 2 (placeholder) + 4 + 4 = 10 seconds of finished segments.
    expect(keyframeStartOffset(playlist(open))).toBeCloseTo(10.02, 5);
  });

  it('takes a keyframe in the middle of a segment when it is the newest', () => {
    const open = [part(0.2, 20, true), part(0.2, 21), part(0.2, 22), part(0.2, 23, true), ...Array.from({ length: 6 }, (_, i) => part(0.2, 24 + i))];
    expect(keyframeStartOffset(playlist(open))).toBeCloseTo(10.62, 5);
  });

  it('leaves out a keyframe newer than the player would start at', () => {
    // The open segment is one part old: starting there would be ahead of the
    // half second the server asks players to stay back.
    expect(keyframeStartOffset(playlist([part(0.2, 20, true)]))).toBeCloseTo(6.02, 5);
  });

  it('goes back to the keyframe behind where a player holding more video in hand starts', () => {
    // Open segment: keyframes 0.2 and 0.8 seconds in, two seconds long so far.
    const open = [part(0.2, 20), part(0.2, 21, true), part(0.2, 22), part(0.2, 23), part(0.2, 24, true), ...Array.from({ length: 5 }, (_, i) => part(0.2, 25 + i))];
    const text = playlist(open);
    expect(readLiveStart(text)?.keyframeAt).toBeCloseTo(10.82, 5);
    // One second behind the newest part: the earlier of the two.
    expect(readLiveStart(text, 1.5)?.keyframeAt).toBeCloseTo(10.22, 5);
    // Three seconds behind is in the segment before, which opens on one.
    expect(readLiveStart(text, 3)?.keyframeAt).toBeCloseTo(6.02, 5);
  });

  it('has no answer without parts, for a delta update, or when the server already says', () => {
    expect(keyframeStartOffset('#EXTM3U\n#EXTINF:4,\na.mp4\n#EXTINF:4,\nb.mp4')).toBeNull();
    const open = [part(0.2, 20, true), part(0.2, 21), part(0.2, 22), part(0.2, 23)];
    expect(keyframeStartOffset(playlist(open, '#EXT-X-SKIP:SKIPPED-SEGMENTS=3'))).toBeNull();
    expect(keyframeStartOffset(playlist(open, '#EXT-X-START:TIME-OFFSET=-3'))).toBeNull();
  });

  it('has no answer when no listed part is a keyframe', () => {
    const text = playlist([part(0.2, 20), part(0.2, 21), part(0.2, 22), part(0.2, 23)]).split(',INDEPENDENT=YES').join('');
    expect(keyframeStartOffset(text)).toBeNull();
  });
});

describe('keyframeOffsetIn', () => {
  const start = { keyframeAt: 10.02, mediaSequence: 40, segmentSeconds: [2, 4, 4] };

  it('is unchanged while the playlist still starts at the same segment', () => {
    expect(keyframeOffsetIn(start, '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:40')).toBeCloseTo(10.02, 5);
  });

  it('comes forward by each segment the server has dropped', () => {
    expect(keyframeOffsetIn(start, '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:41')).toBeCloseTo(8.02, 5);
    expect(keyframeOffsetIn(start, '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:42')).toBeCloseTo(4.02, 5);
  });

  it('has no answer once the keyframe has left the playlist, or for an older playlist', () => {
    expect(keyframeOffsetIn(start, '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:43')).toBeCloseTo(0.02, 5);
    expect(keyframeOffsetIn(start, '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:44')).toBeNull();
    expect(keyframeOffsetIn(start, '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:39')).toBeNull();
  });
});

describe('startOnKeyframe', () => {
  type Callbacks = { onSuccess: (response: { data: unknown; url: string }, stats: unknown, context: unknown, net: unknown) => void };
  /** A stand-in for hls.js's loader: `answer` plays the server. */
  class FakeLoader {
    static last: FakeLoader | null = null;
    callbacks: Callbacks | null = null;
    context: { type: string } | null = null;
    constructor() {
      FakeLoader.last = this;
    }
    load(context: { type: string }, _config: unknown, callbacks: Callbacks) {
      this.context = context;
      this.callbacks = callbacks;
    }
    answer(data: unknown) {
      this.callbacks!.onSuccess({ data, url: 'https://live.example/x' }, {}, this.context, null);
    }
  }
  const FakeHls = { DefaultConfig: { loader: FakeLoader } } as unknown as typeof Hls;

  const fetchAs = (config: Partial<HlsConfig>, type: string, body: unknown) => {
    const Loader = (config as unknown as { pLoader: new (c: unknown) => FakeLoader }).pLoader;
    const loader = new Loader({});
    const seen = vi.fn();
    loader.load({ type } as never, {} as never, { onSuccess: (response: { data: unknown }) => seen(response.data) } as never);
    loader.answer(body);
    return seen.mock.calls[0][0] as string;
  };

  const open = [part(0.2, 20, true), ...Array.from({ length: 9 }, (_, i) => part(0.2, 21 + i))];
  const live = playlist(open);

  it('starts low only on a weak link and leaves the next start and manual choices alone', () => {
    const config = Object.freeze({ lowLatencyMode: false });
    const connection = { downlink: 1 };
    vi.stubGlobal('navigator', { connection });
    vi.stubGlobal('localStorage', { getItem: () => 'auto' });
    try {
      expect(startOnKeyframe(FakeHls, config)).toEqual({ ...config, startLevel: 0 });
      expect(startOnKeyframe(FakeHls, { lowLatencyMode: true })).toMatchObject({ startLevel: 0 });
      expect(startOnKeyframe(FakeHls, { startLevel: 2 })).toEqual({ startLevel: 2 });
      for (const choice of ['source', 'light'] as const) {
        setLightChoice(choice);
        expect(startOnKeyframe(FakeHls, config)).toBe(config);
      }
      setLightChoice('auto');
      connection.downlink = 20;
      expect(startOnKeyframe(FakeHls, config)).toBe(config);
      vi.stubGlobal('navigator', {});
      expect(startOnKeyframe(FakeHls, config)).toBe(config);
    } finally {
      setLightChoice('auto');
      vi.unstubAllGlobals();
    }
  });

  it('leaves a normal connection on whole segments unchanged', () => {
    const config = { lowLatencyMode: false, liveSyncDurationCount: 10 };
    expect(startOnKeyframe(FakeHls, config)).toBe(config);
  });

  it('leaves the settings alone when the loader cannot be extended', () => {
    const config = { lowLatencyMode: true };
    expect(startOnKeyframe({} as typeof Hls, config)).toBe(config);
  });

  it('catches up to live after the start, unless the caller set its own rate', () => {
    expect(startOnKeyframe<Partial<HlsConfig>>(FakeHls, { lowLatencyMode: true }).maxLiveSyncPlaybackRate).toBe(1.1);
    expect(startOnKeyframe(FakeHls, { lowLatencyMode: true, maxLiveSyncPlaybackRate: 1 }).maxLiveSyncPlaybackRate).toBe(1);
  });

  it('tags the video playlist and its reloads, and leaves the other playlists alone', () => {
    const config = startOnKeyframe(FakeHls, { lowLatencyMode: true });
    expect(fetchAs(config, 'manifest', '#EXTM3U\nvideo.m3u8')).toBe('#EXTM3U\nvideo.m3u8');
    const first = fetchAs(config, 'level', live);
    expect(first.split('\n')[1]).toBe('#EXT-X-START:TIME-OFFSET=10.02000');
    expect(first.replace('#EXT-X-START:TIME-OFFSET=10.02000\n', '')).toBe(live);
    expect(fetchAs(config, 'audioTrack', live)).toBe(live);
    // The audio track reads its start off whichever reload is newest, so a
    // reload names the same keyframe, not a newer one.
    const later = playlist([part(0.2, 20, true), part(0.2, 21), part(0.2, 22), part(0.2, 23, true), ...Array.from({ length: 8 }, (_, i) => part(0.2, 24 + i))]);
    expect(fetchAs(config, 'level', later).split('\n')[1]).toBe('#EXT-X-START:TIME-OFFSET=10.02000');
  });

  it('measures the keyframe from the new start once the oldest segment has gone', () => {
    const config = startOnKeyframe(FakeHls, { lowLatencyMode: true });
    fetchAs(config, 'level', live);
    // The two-second placeholder at the front has dropped off: a delta update.
    const update = ['#EXTM3U', '#EXT-X-MEDIA-SEQUENCE:1', '#EXT-X-SKIP:SKIPPED-SEGMENTS=1', '#EXTINF:4.00000,', 'v_seg2.mp4'].join('\n');
    expect(fetchAs(config, 'level', update).split('\n')[1]).toBe('#EXT-X-START:TIME-OFFSET=8.02000');
  });

  it('stops once the start is old news', () => {
    const config = startOnKeyframe(FakeHls, { lowLatencyMode: true });
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    try {
      fetchAs(config, 'level', live);
      clock.mockReturnValue(7_000);
      expect(fetchAs(config, 'level', live)).toBe(live);
      // And stays stopped, even if asked again at once.
      clock.mockReturnValue(7_001);
      expect(fetchAs(config, 'level', live)).toBe(live);
    } finally {
      clock.mockRestore();
    }
  });

  it('leaves a playlist with no keyframe to start on as the server sent it', () => {
    const config = startOnKeyframe(FakeHls, { lowLatencyMode: true });
    const plain = '#EXTM3U\n#EXTINF:4,\na.mp4';
    expect(fetchAs(config, 'level', plain)).toBe(plain);
    expect(fetchAs(config, 'level', live)).toBe(live);
  });

  it('starts over on a reload of the source', () => {
    const config = startOnKeyframe(FakeHls, { lowLatencyMode: true });
    fetchAs(config, 'level', live);
    fetchAs(config, 'manifest', '#EXTM3U');
    const moved = playlist([part(0.2, 20, true), part(0.2, 21), part(0.2, 22), part(0.2, 23, true), ...Array.from({ length: 6 }, (_, i) => part(0.2, 24 + i))]);
    expect(fetchAs(config, 'level', moved).split('\n')[1]).toBe('#EXT-X-START:TIME-OFFSET=10.62000');
  });

  it('keeps separate players apart and passes on anything that is not text', () => {
    const one = startOnKeyframe(FakeHls, { lowLatencyMode: true });
    const two = startOnKeyframe(FakeHls, { lowLatencyMode: true });
    fetchAs(one, 'level', '#EXTM3U\n#EXTINF:4,\na.mp4');
    expect(fetchAs(one, 'level', live)).toBe(live);
    expect(fetchAs(two, 'level', live)).toContain('#EXT-X-START');
    const bytes = new ArrayBuffer(4);
    expect(fetchAs(two, 'level', bytes)).toBe(bytes);
  });
});
