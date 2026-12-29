import { afterEach, describe, expect, it, vi } from 'vitest';
import { coverFromVideo, coverTimes } from '../video-cover';

/** A clip whose frames are black until `blackUntil` seconds. */
function clip(duration: number, blackUntil: number) {
  const seeks: number[] = [];
  const video = {
    duration, videoWidth: 640, videoHeight: 360, onseeked: null as null | (() => void), at: 0,
    set currentTime(time: number) { this.at = time; seeks.push(time); queueMicrotask(() => this.onseeked?.()); },
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
    getImageData: () => {
      const data = new Uint8ClampedArray(32 * 18 * 4);
      if (video.at >= blackUntil) data.fill(200, 0, 400);
      return { data };
    },
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (done) { done(new Blob(['frame'])); });
  return { video: video as unknown as HTMLVideoElement, seeks };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('a clip\'s cover', () => {
  it('looks a second in first, then further on', () => {
    expect(coverTimes(28)).toEqual([1, 3, 14]);
    expect(coverTimes(0)).toEqual([0]);
    expect(coverTimes(Infinity)).toEqual([0]);
  });

  it('takes the first look when it has a picture', async () => {
    const { video, seeks } = clip(28, 0);
    expect(await coverFromVideo(video)).toBeInstanceOf(Blob);
    expect(seeks).toEqual([1]);
  });

  it('goes past a black opening', async () => {
    const { video, seeks } = clip(28, 2);
    await coverFromVideo(video);
    expect(seeks).toEqual([1, 3]);
  });

  it('keeps the first look of a clip that is black all through', async () => {
    const { video, seeks } = clip(28, 99);
    await coverFromVideo(video);
    expect(seeks).toEqual([1, 3, 14, 1]);
  });
});
