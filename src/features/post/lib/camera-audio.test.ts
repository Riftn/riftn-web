// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BlobSource, Input, WEBM } from 'mediabunny';
import { silentCameraVideo } from './camera-audio';

// Minimal live WebM (no duration in the header), one black VP8 frame and Opus audio.
const capture = new Blob([Buffer.from(
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////EU2bdKtNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHLTbuMU6uEElTDZ1OsggF+7AEAAAAAAABoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmpSrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDMWVK5rQK2uAQAAAAAAAD/XgQFzxYimh4WzcIuZNJyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhAvrwgDgkLCBELqBEJqBAlWwhFW5gQGuAQAAAAAAAFzXgQJzxYhgasu+qu//D5yBACK1nIN1bmSIgQCGhkFfT1BVU1aqg2MuoFa7hATEtACDgQLhkZ+BAbWIQOdwAAAAAABiZIEQY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2dAjXNzn2PAgGfImUWjh0VOQ09ERVJEh4xMYXZmNjEuNy4xMDNzc7JjwItjxYimh4WzcIuZNGfIoUWjh0VOQ09ERVJEh5RMYXZjNjEuMTkuMTAxIGxpYnZweHNzs2PAi2PFiGBqy76q7/8PZ8iiRaOHRU5DT0RFUkSHlUxhdmM2MS4xOS4xMDEgbGlib3B1cx9DtnXn54EAo4eCAACA+P/+o6OBAACAEAIAnQEqEAAQAABHCIWFiIWEiAICAAwNYAD+/6tQgKOHggAVgPj//qOHggApgPj//qOHggA9gPj//qOHggBRgPj//qCQoYeCAGUA+P/+daKEAM3+YA==', 'base64',
)], { type: 'video/webm' });

async function trackTypes(blob: Blob) {
  const input = new Input({ source: new BlobSource(blob), formats: [WEBM] });
  try {
    return (await input.getTracks()).map(track => track.type);
  } finally {
    input.dispose();
  }
}

describe('camera video mute', () => {
  it('removes the audio track before upload and leaves the original intact', async () => {
    const silent = await silentCameraVideo(capture);
    expect(silent.type).toBe('video/webm');
    expect(await trackTypes(silent)).toEqual(['video']);
    expect(await trackTypes(capture)).toEqual(['video', 'audio']);
  });

  it('rejects invalid recordings instead of returning the original', async () => {
    await expect(silentCameraVideo(new Blob(['invalid']))).rejects.toThrow();
  });
});
