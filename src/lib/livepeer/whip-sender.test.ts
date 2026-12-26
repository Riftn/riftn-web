import { describe, expect, it, vi } from 'vitest';
import { tuneVideoSender } from './whip';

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
