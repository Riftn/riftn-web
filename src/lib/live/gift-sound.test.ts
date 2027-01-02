// @vitest-environment jsdom
import { existsSync, statSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GIFT_TIERS } from './gift-tiers';

const started: number[] = [];
const gains: Array<{ value: number; setTargetAtTime: ReturnType<typeof vi.fn> }> = [];
class FakeAudio {
  state = 'running';
  currentTime = 0;
  destination = {};
  resume = () => Promise.resolve();
  decodeAudioData = () => Promise.resolve({ duration: 2 });
  createGain() {
    const gain = { value: 1, setTargetAtTime: vi.fn() };
    gains.push(gain);
    return { gain, connect() {}, disconnect() {} };
  }
  createBufferSource() {
    return { connect() {}, start: (_when: number, offset: number) => started.push(offset), stop() {} };
  }
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(() => {
  vi.resetModules();
  started.length = 0;
  gains.length = 0;
  vi.stubGlobal('AudioContext', FakeAudio);
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })));
});

describe('gift sounds', () => {
  it('keeps AppleSauce and the small gifts silent and other files light', () => {
    for (const { key, min, small } of GIFT_TIERS) {
      const file = `public/gift-show/sound/${key}.mp3`;
      expect(!!small, key).toBe(min < 1000);
      const audible = !small && key !== 'applesauce';
      expect(existsSync(file), key).toBe(audible);
      if (audible) expect(statSync(file).size, key).toBeLessThan(150_000);
    }
  });

  it('plays a gift at the loudness of the player, and nothing on a muted one', async () => {
    const { playGiftSound } = await import('./gift-sound');
    playGiftSound('heart', 0);
    playGiftSound('applesauce', 1);
    expect(fetch).not.toHaveBeenCalled();
    await settle();
    expect(started).toHaveLength(0);
    playGiftSound('heart', 0.4);
    await settle();
    expect(started).toHaveLength(1);
    expect(gains[1].value).toBe(0.4);
  });

  it('stays quiet for a gift cut short before its file arrived', async () => {
    const { playGiftSound } = await import('./gift-sound');
    playGiftSound('heart', 1)();
    await settle();
    expect(started).toHaveLength(0);
  });

  it('drops under a tip message and comes back after it', async () => {
    const speech = await import('./tip-tts');
    const { playGiftSound } = await import('./gift-sound');
    playGiftSound('heart', 1);
    vi.stubGlobal('speechSynthesis', undefined);
    speech.speakTipMessage('hello there');
    await settle();
    expect(gains[0].setTargetAtTime.mock.calls.map((call) => call[0])).toEqual([0.25, 1]);
  });
});
