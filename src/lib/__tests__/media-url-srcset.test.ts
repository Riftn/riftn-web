import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cdnImage, cdnImageSource, cdnImageSrcSet, isImageCopyUrl } from '../media-url';

const CDN = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com';
const RAW = `${CDN}/feed-images/2038-1.jpg`;
const copy = (w: number) => `${RAW}.w${w}.webp`;

describe('cdnImage picks a ready-made copy', () => {
  it('takes the smallest copy at least as wide as asked', () => {
    expect(cdnImage(RAW, { width: 64 })).toBe(copy(160));
    expect(cdnImage(RAW, { width: 160 })).toBe(copy(160));
    expect(cdnImage(RAW, { width: 192 })).toBe(copy(400));
    expect(cdnImage(RAW, { width: 736 })).toBe(copy(800));
  });

  it('serves the original past the largest copy, or with no width', () => {
    expect(cdnImage(RAW, { width: 1080 })).toBe(RAW);
    expect(cdnImage(RAW)).toBe(RAW);
  });

  it('keeps a query string after the copy name', () => {
    expect(cdnImage(`${CDN}/avatars/0xa.jpg?v=3`, { width: 96 })).toBe(`${CDN}/avatars/0xa.jpg.w160.webp?v=3`);
  });

  it('has a copy of older profile pictures that kept no picture ending', () => {
    expect(cdnImage(`${CDN}/avatars/0xa.octet-stream?v=3`, { width: 96 })).toBe(`${CDN}/avatars/0xa.octet-stream.w160.webp?v=3`);
    expect(cdnImage(`${CDN}/images/1.octet-stream`, { width: 96 })).toBe(`${CDN}/images/1.octet-stream`);
  });

  it('never builds a paid resize for our pictures', () => {
    for (const width of [64, 96, 128, 192, 256, 360, 480, 736, 1100, 1440, 1920]) {
      expect(cdnImage(RAW, { width })).not.toContain('/cdn-cgi/');
    }
  });

  it('leaves GIF, SVG and other hosts alone', () => {
    expect(cdnImage(`${CDN}/images/loop.gif`, { width: 300 })).toBe(`${CDN}/images/loop.gif`);
    expect(cdnImage('https://api.dicebear.com/7.x/thumbs/svg?seed=x', { width: 64 })).toBe('https://api.dicebear.com/7.x/thumbs/svg?seed=x');
  });
});

it('asks for the first picture in the same steps from the page file', () => {
  const steps = (file: string, pattern: RegExp) => readFileSync(resolve(process.cwd(), file), 'utf8').match(pattern)?.[1];
  expect(steps('index.html', /var ladder = \[([^\]]+)\]/)).toBe(steps('src/lib/media-url.ts', /WIDTH_LADDER = \[([^\]]+)\]/));
});

describe('picture sizes by screen width', () => {
  const load = async (wide: boolean, dpr: number) => {
    vi.resetModules();
    vi.stubGlobal('devicePixelRatio', dpr);
    vi.stubGlobal('matchMedia', () => ({ matches: wide, addEventListener() {} }));
    return import('../media-url');
  };
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('offers the original after the copies on wide screens', async () => {
    const m = await load(true, 2);
    expect(m.cdnImageSrcSet(RAW, [360, 480, 736, 1100])).toBe(`${copy(400)} 360w, ${copy(800)} 736w, ${RAW} 1100w`);
    expect(m.cdnImage(RAW, { width: m.deviceWidth(680) })).toBe(RAW);
  });

  it('never sends a phone the original for a photo in the feed', async () => {
    const m = await load(false, 3);
    expect(m.cdnImageSrcSet(RAW, [400, 800, 1440])).toBe(`${copy(400)} 400w, ${copy(800)} 800w`);
    expect(m.cdnImage(RAW, { width: m.deviceWidth(360) })).toBe(copy(800));
    expect(m.cdnImage(RAW, { width: m.deviceWidth(120) })).toBe(copy(400));
    expect(m.cdnImage(RAW, { width: m.deviceWidth(40) })).toBe(copy(160));
    // 156 px: the copy of 160 is enough.
    expect(m.cdnImage(RAW, { width: m.deviceWidth(52) })).toBe(copy(160));
  });

  it('keeps the original in a list that has no copy to offer', async () => {
    const m = await load(false, 3);
    expect(m.cdnImageSrcSet(RAW, [1080, 1440])).toBe(`${RAW} 1440w`);
  });
});

describe('cdnImageSrcSet', () => {

  it('starts from the original whatever it is handed', () => {
    expect(cdnImageSrcSet(copy(160), [480])).toBe(`${copy(800)} 480w`);
  });

  it('returns undefined for anything it cannot resize, so the caller omits srcset', () => {
    expect(cdnImageSrcSet(undefined, [480])).toBeUndefined();
    expect(cdnImageSrcSet('https://api.dicebear.com/7.x/thumbs/svg?seed=x', [480])).toBeUndefined();
    expect(cdnImageSrcSet(`${CDN}/images/loop.gif`, [480])).toBeUndefined();
  });
});

describe('cdnImageSource', () => {
  it('steps back from a copy to the file that was uploaded', () => {
    expect(cdnImageSource(copy(400))).toBe(RAW);
    expect(cdnImageSource(`${CDN}/avatars/0xa.jpg.w160.webp?v=3`)).toBe(`${CDN}/avatars/0xa.jpg?v=3`);
    expect(isImageCopyUrl(copy(800))).toBe(true);
    expect(isImageCopyUrl(RAW)).toBe(false);
  });

  it('leaves anything else alone', () => {
    expect(cdnImageSource(RAW)).toBe(RAW);
    expect(cdnImageSource('blob:https://riftn.com/9f2c')).toBe('blob:https://riftn.com/9f2c');
    expect(cdnImageSource(undefined)).toBeUndefined();
  });
});

describe('a transform URL saved in a feed, draft or page', () => {
  const current = `https://origin.dehub.io/cdn-cgi/image/format=auto,quality=80,width=1080/${RAW}`;
  const old = `https://dehub.io/cdn-cgi/image/format=auto,quality=80,width=1080/${RAW}`;

  it('is served from a copy or the original instead', () => {
    for (const saved of [current, old]) {
      expect(cdnImageSource(saved)).toBe(RAW);
      expect(cdnImage(saved)).toBe(RAW);
      expect(cdnImage(saved, { width: 160 })).toBe(copy(160));
      expect(cdnImageSrcSet(saved, [480])).toBe(`${copy(800)} 480w`);
    }
  });
});
