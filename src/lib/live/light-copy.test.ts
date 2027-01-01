import { describe, expect, it, vi } from 'vitest';
import { onWeakConnection, isLightCopyUrl, lightCopyUrlFor, stallCounter, STALL_WINDOW_MS } from './light-copy';

const id = '0123456789abcdef01234567';

describe('the light copy of a live', () => {
  it('sits beside the original and the AAC copy on the same host', () => {
    expect(lightCopyUrlFor(`https://live.example/${id}/index.m3u8`)).toBe(`https://live.example/${id}-lo/index.m3u8`);
    expect(lightCopyUrlFor(`https://live.example/${id}-aac/index.m3u8`)).toBe(`https://live.example/${id}-lo/index.m3u8`);
    expect(lightCopyUrlFor(`https://live.example/${id}-lo/index.m3u8`)).toBe(`https://live.example/${id}-lo/index.m3u8`);
  });

  it('is only made of a real stream shape', () => {
    expect(lightCopyUrlFor('https://livepeercdn.studio/hls/abc/index.m3u8')).toBeUndefined();
    expect(lightCopyUrlFor('https://live.example/made-up/index.m3u8')).toBeUndefined();
    expect(lightCopyUrlFor(undefined)).toBeUndefined();
  });

  it('is recognised by URL', () => {
    expect(isLightCopyUrl(`https://live.example/${id}-lo/index.m3u8`)).toBe(true);
    expect(isLightCopyUrl(`https://live.example/${id}/index.m3u8`)).toBe(false);
  });

  it('is asked for after two stalls within 30 seconds, not two far apart', () => {
    let now = 0;
    const counter = stallCounter(() => now);
    expect(counter.note()).toBe(false);
    now += STALL_WINDOW_MS + 1;
    expect(counter.note()).toBe(false);
    now += 5_000;
    expect(counter.note()).toBe(true);
  });
});

it('rechecks bandwidth on reconnect even when the effective type stays 3g', () => {
  const connection = { effectiveType: '3g', downlink: 20, saveData: false };
  let pref = 'auto';
  vi.stubGlobal('navigator', { connection });
  vi.stubGlobal('localStorage', { getItem: () => pref });
  try {
    expect(onWeakConnection()).toBe(false);
    connection.downlink = 1;
    expect(onWeakConnection()).toBe(true);
    connection.downlink = 20;
    expect(onWeakConnection()).toBe(false);
    pref = 'on';
    expect(onWeakConnection()).toBe(true);
    pref = 'auto';
    connection.saveData = true;
    expect(onWeakConnection()).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});
