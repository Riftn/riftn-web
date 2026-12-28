import { afterEach, describe, expect, it, vi } from 'vitest';
import { AD_MEDIA_MAX_BYTES, adLink, mediaFits, prepareAdMedia } from './ad-media';

const file = (type: string) => new File(['x'], 'ad', { type });
const opens = () => vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10, close() {} }));
const fails = () => vi.stubGlobal('createImageBitmap', async () => { throw new Error('no'); });

afterEach(() => vi.unstubAllGlobals());

describe('ad media', () => {
  it('sends a photo the browser can open', async () => {
    opens();
    const photo = file('image/jpeg');
    expect(await prepareAdMedia(photo)).toBe(photo);
  });
  it('refuses a picture that would show blank', async () => {
    fails();
    await expect(prepareAdMedia(file('image/heic'))).rejects.toThrow('JPG or PNG');
    await expect(prepareAdMedia(file('image/jpeg'))).rejects.toThrow('JPG or PNG');
  });
  it('refuses other video types and files over the limit', async () => {
    await expect(prepareAdMedia(file('video/x-msvideo'))).rejects.toThrow('MP4');
    const big = file('video/mp4');
    Object.defineProperty(big, 'size', { value: AD_MEDIA_MAX_BYTES + 1 });
    await expect(prepareAdMedia(big)).rejects.toThrow('100 MB');
  });
  it('keeps a picture off a video ad', () => {
    expect(mediaFits('https://a.co/x.png', 'video')).toBe(false);
    expect(mediaFits('https://a.co/x.mp4', 'video')).toBe(true);
    expect(mediaFits('https://a.co/x.png', 'text')).toBe(true);
  });
  it('fills in https and refuses what is not a web address', () => {
    expect(adLink(' ')).toBeNull();
    expect(adLink('play.google.com/store')).toBe('https://play.google.com/store');
    expect(adLink('https://play.')).toBe(false);
    expect(adLink('javascript:alert(1)')).toBe(false);
  });
});
