import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextPlaybackRate, playbackRates } from './video-preferences';

describe('player speeds', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('steps past 2x to 3x and 4x, then wraps', () => {
    vi.stubGlobal('navigator', { ...navigator, vendor: 'Google Inc.' });
    expect(nextPlaybackRate(2)).toBe(3);
    expect(nextPlaybackRate(3)).toBe(4);
    expect(nextPlaybackRate(4)).toBe(0.5);
  });

  it('stops at 2x on Apple browsers', () => {
    vi.stubGlobal('navigator', { ...navigator, vendor: 'Apple Computer, Inc.' });
    expect(Math.max(...playbackRates())).toBe(2);
    expect(nextPlaybackRate(2)).toBe(0.5);
  });
});
