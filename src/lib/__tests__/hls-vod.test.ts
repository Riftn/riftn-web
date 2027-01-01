import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../logger', () => ({ logToBackend: vi.fn() }));

/** Stand-in for hls.js: records what the module asks of it. */
const instances: FakeHls[] = [];
let mseSupported = true;
class FakeHls {
  static Events = { MANIFEST_PARSED: 'hlsManifestParsed', ERROR: 'hlsError', FRAG_BUFFERED: 'hlsFragBuffered' };
  static ErrorTypes = { MEDIA_ERROR: 'mediaError', NETWORK_ERROR: 'networkError' };
  static isSupported = () => mseSupported;
  config: Record<string, any>;
  handlers = new Map<string, (event: string, data?: any) => void>();
  source?: string;
  media?: HTMLVideoElement;
  bandwidthEstimate = NaN;
  levels = [{ width: 640, height: 360 }, { width: 2160, height: 3840 }, { width: 0, height: 0 }];
  manualLevel = -1;
  set nextLevel(value: number) { this.manualLevel = value; }
  startLoad = vi.fn();
  stopLoad = vi.fn();
  destroy = vi.fn();
  recoverMediaError = vi.fn();
  constructor(config: Record<string, any>) {
    this.config = { ...config };
    instances.push(this);
  }
  on(event: string, handler: (event: string, data?: any) => void) { this.handlers.set(event, handler); }
  loadSource(url: string) { this.source = url; }
  attachMedia(el: HTMLVideoElement) { this.media = el; }
  emit(event: string, data?: any) { this.handlers.get(event)?.(event, data); }
}
vi.mock('hls.js', () => ({ default: FakeHls }));

import {
  readNativeChoices,
  videoQuality,
  selectVideoQuality,
  clearVideoSource,
  isLadderPlayback,
  playsSmall,
  reloadVideoSource,
  setVideoSource,
  syncVideoLoad,
  videoSourceOf,
} from '../hls-vod';

const MP4 = 'https://cdn.test/videos/42.mp4';
let ladderCount = 0;
/** A fresh ladder per test: retired ladders stay retired for the module's life. */
const freshLadder = () => `https://cdn.test/videos/42/hls/r${++ladderCount}/master.m3u8`;
/** Let the dynamic hls.js import settle. */
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0));
};

function video({ nativeHls = false } = {}) {
  const el = document.createElement('video');
  el.load = vi.fn();
  el.play = vi.fn().mockResolvedValue(undefined);
  el.pause = vi.fn();
  el.canPlayType = vi.fn((type: string) => (nativeHls && type === 'application/vnd.apple.mpegurl' ? 'maybe' : '')) as any;
  return el;
}

const setVendor = (vendor: string) => Object.defineProperty(navigator, 'vendor', { value: vendor, configurable: true });

describe('hls-vod', () => {
  // Resolve the mocked module once, so every later dynamic import is a cache hit.
  beforeAll(async () => {
    await import('hls.js');
  });
  beforeEach(() => {
    instances.length = 0;
    mseSupported = true;
    setVendor('Google Inc.');
  });
  afterEach(() => setVendor(''));

  it('switches a native master in place and keeps a paused viewer at the same time', async () => {
    setVendor('Apple Computer, Inc.');
    const el = video({ nativeHls: true });
    const hls = freshLadder();
    const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=20000000,RESOLUTION=2160x3840\n2160p.m3u8\n';
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => master })));
    try {
      setVideoSource(el, { src: MP4, hls });
      await readNativeChoices(el, new AbortController().signal);
      expect(videoQuality(el).choices).toEqual([2160]);
      el.currentTime = 27;
      el.volume = 0.3;
      el.muted = true;
      el.playbackRate = 1.5;
      selectVideoQuality(el, 2160);
      expect(el.src).toMatch(/master\.m3u8\?quality=2160$/);
      el.currentTime = 0;
      el.dispatchEvent(new Event('loadedmetadata'));
      expect([el.currentTime, el.volume, el.muted, el.playbackRate]).toEqual([27, 0.3, true, 1.5]);
      expect(el.play).not.toHaveBeenCalled();
      selectVideoQuality(el, 0);
      expect(el.src).toBe(hls);
      expect(videoQuality(el).selected).toBe(0);
    } finally {
      clearVideoSource(el);
      vi.unstubAllGlobals();
    }
  });

  it('switches real portrait levels in place and restores Auto', async () => {
    const el = video();
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    const player = instances[0];
    player.emit(FakeHls.Events.MANIFEST_PARSED);
    el.currentTime = 31;
    el.muted = true;
    expect(videoQuality(el)).toEqual({ choices: [2160, 360], selected: 0 });
    selectVideoQuality(el, 2160);
    selectVideoQuality(el, 1440);
    expect(player.manualLevel).toBe(1);
    selectVideoQuality(el, 0);
    expect(player.manualLevel).toBe(-1);
    expect([el.currentTime, el.muted, el.paused]).toEqual([31, true, true]);
    expect(player.destroy).not.toHaveBeenCalled();
  });

  it('plays the MP4 untouched when a post has no ladder', () => {
    const el = video();
    setVideoSource(el, { src: MP4 });
    expect(el.getAttribute('src')).toBe(MP4);
    expect(videoSourceOf(el)).toBe(MP4);
    expect(isLadderPlayback(el)).toBe(false);
  });

  it('plays the ladder through hls.js, starting a feed card on the lowest rung', async () => {
    const el = video();
    const ladder = freshLadder();
    setVideoSource(el, { src: MP4, hls: ladder, startLow: true });
    // Asking "does this element have its media?" answers the post, not the blob: URL.
    expect(videoSourceOf(el)).toBe(MP4);
    await flush();
    const [player] = instances;
    expect(player.source).toBe(ladder);
    expect(player.media).toBe(el);
    expect(player.config).toMatchObject({ startLevel: 0, capLevelToPlayerSize: true, autoStartLoad: false });
    expect(isLadderPlayback(el)).toBe(true);
  });

  it('starts the post page wherever the connection allows', async () => {
    const el = video();
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    expect(instances[0].config.startLevel).toBe(-1);
  });

  describe('with Data saver on', () => {
    beforeEach(() => localStorage.setItem('dehub_lite_mode', 'on'));
    afterEach(() => localStorage.removeItem('dehub_lite_mode'));

    it('stays on the lowest rung in hls.js', async () => {
      const el = video();
      setVideoSource(el, { src: MP4, hls: freshLadder() });
      await flush();
      instances[0].emit(FakeHls.Events.MANIFEST_PARSED);
      expect(videoQuality(el).choices).toEqual([360]);
      selectVideoQuality(el, 2160);
      expect(instances[0].manualLevel).toBe(-1);
      expect(instances[0].config).toMatchObject({ startLevel: 0, capLevelToPlayerSize: false });
      expect((instances[0] as any).autoLevelCapping).toBe(0);
    });

    it('asks for the one-quality ladder where the browser plays HLS itself, once', () => {
      setVendor('Apple Computer, Inc.');
      const el = video({ nativeHls: true });
      const hls = 'https://cdn.test/videos/42/hls/small1/master.m3u8';
      setVideoSource(el, { src: MP4, hls });
      expect(el.getAttribute('src')).toMatch(/\/api\/media\/low\/42\/small1\/master\.m3u8$/);
      const set = vi.spyOn(el, 'src', 'set');
      setVideoSource(el, { src: MP4, hls });
      expect(set).not.toHaveBeenCalled();
    });

    it('lets a video play by itself only when it has a ladder', () => {
      expect(playsSmall(freshLadder())).toBe(true);
      expect(playsSmall(undefined)).toBe(false);
      expect(playsSmall(MP4)).toBe(false);
    });
  });

  it('keeps to the preload rules: nothing for none, one segment for metadata, a buffer once playing', async () => {
    const el = video();
    el.preload = 'none';
    setVideoSource(el, { src: MP4, hls: freshLadder(), startLow: true });
    await flush();
    const [player] = instances;
    player.emit(FakeHls.Events.MANIFEST_PARSED);
    expect(player.startLoad).not.toHaveBeenCalled();

    el.preload = 'metadata';
    syncVideoLoad(el);
    expect(player.startLoad).toHaveBeenCalledTimes(1);
    expect(player.config.maxBufferLength).toBe(4);
    // A ceiling, not just a target: hls.js would otherwise read ahead by bytes.
    expect(player.config.maxMaxBufferLength).toBe(4);

    Object.defineProperty(el, 'paused', { value: false, configurable: true });
    el.dispatchEvent(new Event('play'));
    expect(player.config.maxBufferLength).toBe(30);
    expect(player.config.maxMaxBufferLength).toBe(30);
    expect(player.startLoad).toHaveBeenCalledTimes(1);
  });

  it('keeps the next short to a short head start, and stops a paused short reading ahead', async () => {
    const el = video();
    el.preload = 'auto';
    setVideoSource(el, { src: MP4, hls: freshLadder(), startLow: true });
    await flush();
    const [player] = instances;
    player.emit(FakeHls.Events.MANIFEST_PARSED);
    // Waiting for the swipe: enough to start at once, not 30 seconds that
    // would compete with the short being watched.
    expect(player.startLoad).toHaveBeenCalledTimes(1);
    expect(player.config.maxBufferLength).toBe(6);

    Object.defineProperty(el, 'paused', { value: false, configurable: true });
    el.dispatchEvent(new Event('play'));
    expect(player.config.maxBufferLength).toBe(30);

    // Swiped away: it drops to metadata and pauses, and must stop fetching.
    el.preload = 'metadata';
    Object.defineProperty(el, 'paused', { value: true, configurable: true });
    el.dispatchEvent(new Event('pause'));
    expect(player.config.maxBufferLength).toBe(4);
    expect(player.config.maxMaxBufferLength).toBe(4);

    el.preload = 'none';
    syncVideoLoad(el);
    expect(player.config.maxBufferLength).toBe(4);
    expect(player.startLoad).toHaveBeenCalledTimes(1);
  });

  describe('a ladder whose rungs cut at different instants', () => {
    /** Records every seek the module makes on the element. */
    function seekable(at: number) {
      const el = video();
      const seeks: number[] = [];
      let now = at;
      Object.defineProperty(el, 'currentTime', { configurable: true, get: () => now, set: (value: number) => { seeks.push(value); now = value; } });
      Object.defineProperty(el, 'readyState', { configurable: true, get: () => 4 });
      return { el, seeks, moveTo: (value: number) => { now = value; } };
    }
    const buffered = (player: FakeHls, level: number, start: number, end: number) =>
      player.emit(FakeHls.Events.FRAG_BUFFERED, { frag: { type: 'main', sn: 1, level, start, end } });

    it('restarts the picture from the new rung when its fragment replaces what is on screen', async () => {
      const { el, seeks } = seekable(0);
      setVideoSource(el, { src: MP4, hls: freshLadder(), startLow: true });
      await flush();
      const player = instances[0];
      buffered(player, 0, 0, 4);
      expect(seeks).toEqual([]);
      // The full-size rung's first fragment runs from the start to 7.6 s.
      buffered(player, 2, 0.07, 7.7);
      expect(seeks).toEqual([0]);
    });

    it('leaves the picture alone when the new rung takes over ahead of it', async () => {
      const { el, seeks, moveTo } = seekable(1);
      setVideoSource(el, { src: MP4, hls: freshLadder(), startLow: true });
      await flush();
      const player = instances[0];
      buffered(player, 0, 0, 4);
      buffered(player, 0, 4, 8);
      moveTo(5);
      buffered(player, 2, 7.63, 15.97);
      // Lined-up rungs and one rung throughout never seek either.
      buffered(player, 1, 15.97, 24.3);
      buffered(player, 1, 24.3, 32.6);
      expect(seeks).toEqual([]);
    });

    it('starts the next video on the speed the last one measured', async () => {
      setVideoSource(video(), { src: MP4, hls: freshLadder() });
      await flush();
      instances[0].bandwidthEstimate = 6_000_000;
      buffered(instances[0], 0, 0, 4);
      setVideoSource(video(), { src: MP4, hls: freshLadder() });
      await flush();
      expect(instances[1].config.abrEwmaDefaultEstimate).toBe(6_000_000);
    });
  });

  it('never restarts the download when the same post is asked for again', async () => {
    const el = video();
    const ladder = freshLadder();
    setVideoSource(el, { src: MP4, hls: ladder, startLow: true });
    await flush();
    // The post page adopting the feed card's element, with or without the ladder on its copy.
    setVideoSource(el, { src: MP4, hls: ladder });
    setVideoSource(el, { src: MP4 });
    await flush();
    expect(instances).toHaveLength(1);
    expect(instances[0].destroy).not.toHaveBeenCalled();
  });

  it('falls back to the MP4 on a fatal ladder error, at the same position, and retires the ladder', async () => {
    const el = video();
    const ladder = freshLadder();
    setVideoSource(el, { src: MP4, hls: ladder });
    await flush();
    const [player] = instances;
    Object.defineProperty(el, 'paused', { value: false, configurable: true });
    Object.defineProperty(el, 'currentTime', { value: 12, writable: true, configurable: true });
    player.emit(FakeHls.Events.ERROR, { fatal: true, type: FakeHls.ErrorTypes.NETWORK_ERROR, details: 'fragLoadError' });

    expect(player.destroy).toHaveBeenCalled();
    expect(el.getAttribute('src')).toBe(MP4);
    expect(el.currentTime).toBe(12);
    expect(el.play).toHaveBeenCalled();

    // Another card for the same post goes straight to the MP4.
    const other = video();
    setVideoSource(other, { src: MP4, hls: ladder });
    expect(other.getAttribute('src')).toBe(MP4);
  });

  describe('a ladder the wrong shape for its post', () => {
    function withFrame(el: HTMLVideoElement, width: number, height: number) {
      Object.defineProperty(el, 'videoWidth', { value: width, configurable: true });
      Object.defineProperty(el, 'videoHeight', { value: height, configurable: true });
      el.poster = 'https://cdn.test/images/42.jpg';
    }

    it('plays the MP4 when an upright phone video was squeezed into a landscape ladder', async () => {
      const el = video();
      setVideoSource(el, { src: MP4, hls: freshLadder(), aspect: 540 / 960 });
      await flush();
      withFrame(el, 854, 480);
      el.dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(instances[0].destroy).toHaveBeenCalled();
      expect(el.getAttribute('src')).toBe(MP4);
    });

    it('keeps a ladder whose picture matches the post', async () => {
      const el = video();
      setVideoSource(el, { src: MP4, hls: freshLadder(), aspect: 1280 / 720 });
      await flush();
      withFrame(el, 854, 480);
      el.dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(instances[0].destroy).not.toHaveBeenCalled();
      expect(isLadderPlayback(el)).toBe(true);
    });

    it('keeps a widescreen film whose poster is an upright one-sheet', async () => {
      // Post 8233: 1920x800 film, 1500x2000 poster. Judging by the poster
      // swapped the ladder for the MP4 a second in: pause, poster, restart.
      const el = video();
      setVideoSource(el, { src: MP4, hls: freshLadder(), aspect: 1920 / 800 });
      await flush();
      withFrame(el, 1920, 800);
      el.dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(instances[0].destroy).not.toHaveBeenCalled();
      expect(isLadderPlayback(el)).toBe(true);
    });

    it('keeps the ladder when the post has no stored size', async () => {
      const el = video();
      setVideoSource(el, { src: MP4, hls: freshLadder() });
      await flush();
      withFrame(el, 854, 480);
      el.dispatchEvent(new Event('loadedmetadata'));
      await flush();
      expect(instances[0].destroy).not.toHaveBeenCalled();
    });
  });

  it('gives a decoder error one recovery before giving up on the ladder', async () => {
    const el = video();
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    const [player] = instances;
    const mediaError = { fatal: true, type: FakeHls.ErrorTypes.MEDIA_ERROR, details: 'bufferAppendError' };
    player.emit(FakeHls.Events.ERROR, mediaError);
    expect(player.recoverMediaError).toHaveBeenCalledTimes(1);
    expect(player.destroy).not.toHaveBeenCalled();
    player.emit(FakeHls.Events.ERROR, mediaError);
    expect(player.destroy).toHaveBeenCalled();
    expect(el.getAttribute('src')).toBe(MP4);
  });

  it('ignores errors hls.js recovers from on its own', async () => {
    const el = video();
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    instances[0].emit(FakeHls.Events.ERROR, { fatal: false, type: FakeHls.ErrorTypes.NETWORK_ERROR, details: 'fragLoadError' });
    expect(instances[0].destroy).not.toHaveBeenCalled();
  });

  it('plays HLS natively on Safari and swallows its error before the card sees a broken post', () => {
    setVendor('Apple Computer, Inc.');
    const el = video({ nativeHls: true });
    const cardSawError = vi.fn();
    el.addEventListener('error', cardSawError);
    const ladder = freshLadder();
    setVideoSource(el, { src: MP4, hls: ladder });
    expect(el.getAttribute('src')).toBe(ladder);
    expect(instances).toHaveLength(0);

    el.dispatchEvent(new Event('error'));
    expect(cardSawError).not.toHaveBeenCalled();
    expect(el.getAttribute('src')).toBe(MP4);

    // Once on the MP4, errors are the card's again.
    el.dispatchEvent(new Event('error'));
    expect(cardSawError).toHaveBeenCalledTimes(1);
  });

  it('plays the MP4 where neither MSE nor native HLS exists', async () => {
    mseSupported = false;
    const el = video();
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    expect(instances).toHaveLength(0);
    expect(el.getAttribute('src')).toBe(MP4);
  });

  it('does not switch a clip that is already playing its MP4 when a ladder turns up', () => {
    const el = video();
    setVideoSource(el, { src: MP4 });
    Object.defineProperty(el, 'paused', { value: false, configurable: true });
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    expect(el.getAttribute('src')).toBe(MP4);
  });

  it('releases hls.js with the element', async () => {
    const el = video();
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    clearVideoSource(el);
    expect(instances[0].destroy).toHaveBeenCalled();
    expect(el.load).toHaveBeenCalled();
    expect(videoSourceOf(el)).toBeNull();
  });

  it('leaves a ladder alone while its master playlist is still loading', async () => {
    const el = video();
    el.preload = 'auto';
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    const [player] = instances;
    // A stall check fires before the manifest arrives (the first short opening).
    reloadVideoSource(el);
    expect(player.stopLoad).not.toHaveBeenCalled();
    player.emit(FakeHls.Events.MANIFEST_PARSED);
    expect(player.startLoad).toHaveBeenCalledTimes(1);
  });

  it('reloads a ladder through hls.js, never load(), which would detach its MediaSource', async () => {
    const el = video();
    el.preload = 'metadata';
    setVideoSource(el, { src: MP4, hls: freshLadder() });
    await flush();
    const [player] = instances;
    player.emit(FakeHls.Events.MANIFEST_PARSED);
    reloadVideoSource(el);
    expect(el.load).not.toHaveBeenCalled();
    expect(player.stopLoad).toHaveBeenCalled();
    expect(player.startLoad).toHaveBeenCalledTimes(2);

    const plain = video();
    setVideoSource(plain, { src: MP4 });
    reloadVideoSource(plain);
    expect(plain.load).toHaveBeenCalled();
  });
});
