import { afterEach, describe, expect, it, vi } from 'vitest';
import { fullSizeGif, gifFile } from '@/lib/gif-file';

const gif = () => new Response(new Blob(['GIF89a'], { type: 'image/gif' }));
afterEach(() => vi.unstubAllGlobals());

describe('a picked GIF', () => {
  const small = 'https://media2.giphy.com/media/v1.abc/xyz/200w.gif?cid=1&rid=200w.gif';

  it('asks for the bigger copy than the one the picker shows', () => {
    expect(fullSizeGif(small)).toBe('https://media2.giphy.com/media/v1.abc/xyz/giphy-downsized-medium.gif?cid=1&rid=200w.gif');
    expect(fullSizeGif('https://cdn.example.com/pack/200w.gif')).toBe('https://cdn.example.com/pack/200w.gif');
  });

  it('becomes a picture file for the post', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => gif()));
    const file = await gifFile(small);
    expect(file?.type).toBe('image/gif');
  });

  it('falls back to the small one, then says it failed', async () => {
    const fetcher = vi.fn(async (url: string) => (url.includes('downsized') ? new Response(null, { status: 404 }) : gif()));
    vi.stubGlobal('fetch', fetcher);
    expect(await gifFile(small)).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(2);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect(await gifFile(small)).toBeNull();
  });
});
