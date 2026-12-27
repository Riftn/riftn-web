import { describe, expect, it, vi } from 'vitest';
import { createAudioYield, pictureIsStarved, tuneVideoSender } from './whip';

function sender(reject?: (params: Record<string, unknown>) => boolean) {
  let current: Record<string, unknown> = { transactionId: 't', encodings: [{}] };
  return {
    getParameters: () => JSON.parse(JSON.stringify(current)),
    setParameters: vi.fn(async (params: Record<string, unknown>) => {
      if (reject?.(params)) throw new Error('refused');
      current = params;
    }),
    read: () => current,
  };
}

function track(surface?: string, contentHint = ''): MediaStreamTrack {
  return { contentHint, getSettings: () => (surface ? { displaySurface: surface } : {}) } as unknown as MediaStreamTrack;
}

describe('tuneVideoSender', () => {
  it('keeps the frame rate of a shared screen and sets its ceiling', async () => {
    const s = sender();
    await tuneVideoSender(s as unknown as RTCRtpSender, track('window'), { maxBitrateKbps: 4500, maxFramerate: 30 });
    expect(s.read()).toMatchObject({ degradationPreference: 'maintain-framerate', encodings: [{ maxBitrate: 4_500_000, maxFramerate: 30 }] });
  });

  it('still sets the ceiling where the preference is refused', async () => {
    const s = sender((p) => 'degradationPreference' in p);
    await tuneVideoSender(s as unknown as RTCRtpSender, track('monitor'), { maxBitrateKbps: 3000 });
    expect(s.read()).toMatchObject({ encodings: [{ maxBitrate: 3_000_000 }] });
    expect(s.read()).not.toHaveProperty('degradationPreference');
  });

  it('leaves a plain camera alone', async () => {
    const s = sender();
    await tuneVideoSender(s as unknown as RTCRtpSender, track());
    expect(s.setParameters).not.toHaveBeenCalled();
  });
});

describe('createAudioYield', () => {
  const starved = { videoKbps: 120, limitation: 'bandwidth', fps: 20, sourceFps: 30 };
  const well = { videoKbps: 3000, limitation: 'none', fps: 20, sourceFps: 30 };

  it('hands the line to the picture when it is starved, and takes it back once well', () => {
    const next = createAudioYield();
    expect(next(starved)).toBeNull();
    expect(next(starved)).toBe(64_000);
    expect(next(starved)).toBeNull();
    for (let i = 0; i < 9; i++) expect(next(well)).toBeNull();
    expect(next(well)).toBe(256_000);
  });

  it('starts the wait over when the line dips again', () => {
    const next = createAudioYield();
    next(starved);
    next(starved);
    for (let i = 0; i < 9; i++) next(well);
    expect(next(starved)).toBeNull();
    expect(next(well)).toBeNull();
  });

  it('keeps full sound on a still picture and on a slow device', () => {
    const next = createAudioYield();
    for (const limitation of ['none', 'cpu', '']) {
      for (let i = 0; i < 5; i++) expect(next({ videoKbps: 40, limitation, fps: 3, sourceFps: 5 })).toBeNull();
    }
  });

  it('gives way when frames go in and none come out, whatever the browser calls it', () => {
    const next = createAudioYield();
    const held = { videoKbps: 0, limitation: 'none', fps: 0, sourceFps: 11.5 };
    expect(next(held)).toBeNull();
    expect(next(held)).toBe(64_000);
  });

  it('keeps full sound on a live with no picture', () => {
    const next = createAudioYield();
    for (let i = 0; i < 5; i++) expect(next({ videoKbps: 0, limitation: '', fps: 0, sourceFps: 0 })).toBeNull();
  });
});

describe('pictureIsStarved', () => {
  const still = { fps: 3, videoKbps: 40, limitation: 'none', sourceFps: 5 };

  it('leaves a still shared window alone, and calls the same reading from a camera', () => {
    expect(pictureIsStarved(still, true)).toBe(false);
    expect(pictureIsStarved({ ...still, fps: 4, limitation: 'bandwidth' }, true)).toBe(false);
    expect(pictureIsStarved({ ...still, fps: 0, sourceFps: 0 }, true)).toBe(false);
    expect(pictureIsStarved(still, false)).toBe(true);
  });

  it('calls a share the line or the device holds back, or whose frames never leave', () => {
    expect(pictureIsStarved({ ...still, fps: 0.3, limitation: 'bandwidth' }, true)).toBe(true);
    expect(pictureIsStarved({ fps: 1.7, videoKbps: 900, limitation: 'cpu', sourceFps: 30 }, true)).toBe(true);
    expect(pictureIsStarved({ fps: 20, videoKbps: 90, limitation: 'bandwidth', sourceFps: 30 }, true)).toBe(true);
    expect(pictureIsStarved({ fps: 0, videoKbps: 0, limitation: 'none', sourceFps: 11.5 }, true)).toBe(true);
  });
});
