import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const CDN = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/';
const DIRECT = 'https://dehubcdn.ams3.digitaloceanspaces.com/';

async function fresh() {
  vi.resetModules();
  sessionStorage.clear();
  return import('@/lib/media-url');
}

describe('direct Spaces address when the CDN is out of reach', () => {
  it('maps CDN files and transforms of them to the direct address, nothing else', async () => {
    const m = await fresh();
    expect(m.directMediaUrl(`${CDN}images/1.jpg`)).toBe(`${DIRECT}images/1.jpg`);
    expect(m.directMediaUrl(`https://origin.dehub.io/cdn-cgi/image/format=auto,width=64/${CDN}avatars/0xa.jpg`)).toBe(`${DIRECT}avatars/0xa.jpg`);
    expect(m.directMediaUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
    expect(m.directMediaUrl(undefined)).toBeUndefined();
  });

  it('leaves URLs alone until the CDN is marked down, then serves direct originals', async () => {
    const m = await fresh();
    expect(m.cdnMediaUrl(`${CDN}videos/1.mp4`)).toBe(`${CDN}videos/1.mp4`);
    expect(m.cdnImage(`${CDN}images/1.jpg`, { width: 360 })).toBe(`${CDN}images/1.jpg.w400.webp`);
    m.markMediaCdnDown();
    expect(m.cdnMediaUrl(`${CDN}videos/1.mp4`)).toBe(`${DIRECT}videos/1.mp4`);
    expect(m.cdnImage(`${CDN}images/1.jpg`, { width: 360 })).toBe(`${DIRECT}images/1.jpg`);
    expect(m.cdnImageSrcSet(`${CDN}images/1.jpg`, [360, 720])).toBeUndefined();
  });

  it('uses the same CDN address as the API client', async () => {
    const { DEHUB_CDN_BASE } = await import('@/lib/api/dehub/core');
    const { SPACES_CDN_BASE } = await import('@/lib/media-cdn');
    expect(SPACES_CDN_BASE).toBe(DEHUB_CDN_BASE);
  });

  it('remembers the state for the session', async () => {
    const m = await fresh();
    m.markMediaCdnDown();
    vi.resetModules();
    const again = await import('@/lib/media-url');
    expect(again.isMediaCdnDown()).toBe(true);
  });
});

// Listeners stay on the shared document between tests: the CDN-up case runs first.
describe('page fallback', () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => { document.body.innerHTML = ''; });
  afterEach(() => { globalThis.fetch = realFetch; });

  it('keeps the CDN when it answers (a single missing file)', async () => {
    vi.resetModules();
    sessionStorage.clear();
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response('', { status: 403 }))) as unknown as typeof fetch;
    const { installImageOriginFallback } = await import('@/lib/image-origin-fallback');
    const media = await import('@/lib/media-url');
    installImageOriginFallback();
    const img = document.createElement('img');
    img.src = `${CDN}images/404.jpg`;
    document.body.append(img);
    img.dispatchEvent(new Event('error'));
    await new Promise((r) => setTimeout(r, 20));
    expect(media.isMediaCdnDown()).toBe(false);
    expect(img.src).toBe(`${CDN}images/404.jpg`);
  });
  it('moves a failed CDN image, and the rest of the page, to the direct address when the CDN host does not answer', async () => {
    vi.resetModules();
    sessionStorage.clear();
    globalThis.fetch = vi.fn((url: string) =>
      String(url).startsWith(CDN) ? Promise.reject(new TypeError('blocked')) : Promise.resolve(new Response('')),
    ) as unknown as typeof fetch;
    const { installImageOriginFallback } = await import('@/lib/image-origin-fallback');
    const media = await import('@/lib/media-url');
    installImageOriginFallback();
    const failed = document.createElement('img');
    failed.src = `${CDN}images/1.jpg`;
    const other = document.createElement('img');
    other.src = `https://origin.dehub.io/cdn-cgi/image/width=64/${CDN}avatars/0xa.jpg`;
    const video = document.createElement('video');
    video.src = `${CDN}videos/1.mp4`;
    document.body.append(failed, other, video);
    failed.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(media.isMediaCdnDown()).toBe(true));
    expect(failed.src).toBe(`${DIRECT}images/1.jpg`);
    expect(other.src).toBe(`${DIRECT}avatars/0xa.jpg`);
    expect(video.src).toBe(`${DIRECT}videos/1.mp4`);
  });

});
