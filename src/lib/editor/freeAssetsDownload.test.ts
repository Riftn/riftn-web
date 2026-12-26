import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadFreeAsset, searchFreeCoverPhotos, type FreeAsset } from './freeAssets';

const asset: FreeAsset = { id: 'audio', source: 'Openverse', kind: 'audio', title: 'Quiet morning', creator: 'Creator', thumbnailUrl: '', downloadUrl: 'https://media.example/track.mp3', landingUrl: 'https://media.example/credits', mimeType: 'audio/mpeg', license: 'CC0', attributionRequired: false, attributionText: '' };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const respond = (response: Response) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

it('finds wide CC0 photos first even when Commons is unavailable', async () => {
  const photo = (id: string, width: number, license = 'cc0') => ({
    id, width, height: 720, license, license_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    url: 'https://media.example/' + id + '.jpg', foreign_landing_url: 'https://example.org/' + id,
  });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ results: [
      photo('small', 500), photo('wide', 1280), photo('wide', 1280), photo('credit', 1500, 'by'),
    ] })));
  expect((await searchFreeCoverPhotos('ocean')).map(item => item.id)).toEqual(['openverse:wide', 'openverse:small']);
  const params = new URL(String(vi.mocked(fetch).mock.calls[1][0])).searchParams;
  expect(params.get('license')).toBe('cc0');
  expect(params.get('q')).toBe('ocean');
});

it('only offers supported Wikimedia photos explicitly marked CC0 and credit-free for covers', async () => {
  const cc0 = 'https://creativecommons.org/publicdomain/zero/1.0/deed.en';
  const photo = (pageid: number, license: string, credit: string | undefined, mime = 'image/jpeg') => ({
    pageid,
    title: `File:Photo ${pageid}.jpg`,
    imageinfo: [{
      url: `https://upload.wikimedia.org/photo-${pageid}.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:Photo_${pageid}.jpg`,
      mime,
      extmetadata: { LicenseUrl: { value: license }, AttributionRequired: { value: credit } },
    }],
  });
  respond(Response.json({ query: { pages: [
    photo(1, cc0, 'false'),
    photo(2, cc0, 'true'),
    photo(3, cc0, undefined),
    photo(4, 'https://creativecommons.org/licenses/by/4.0/', 'false'),
    photo(5, cc0, 'false', 'image/gif'),
  ] } }));
  expect((await searchFreeCoverPhotos('nature')).map(item => item.id)).toEqual(['wikimedia:1']);
  expect(new URL(String(vi.mocked(fetch).mock.calls[0][0])).searchParams.get('gsrsearch')).toBe('nature filetype:bitmap incategory:CC-Zero');
});

it('widens article covers to credited CC BY and BY-SA photos but never NC or ND', async () => {
  const photo = (id: string, license: string, url: string, creator = 'Ana') => ({
    id, width: 1600, height: 900, license, license_version: '2.0', license_url: url, creator,
    url: 'https://media.example/' + id + '.jpg', foreign_landing_url: 'https://example.org/' + id,
  });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ results: [
      photo('by', 'by', 'https://creativecommons.org/licenses/by/2.0/'),
      photo('nc', 'by-nc', 'https://creativecommons.org/licenses/by-nc/2.0/'),
      photo('anon', 'by-sa', 'https://creativecommons.org/licenses/by-sa/2.0/', ''),
      photo('sa', 'by-sa', 'https://creativecommons.org/licenses/by-sa/2.0/'),
    ] })));
  const found = await searchFreeCoverPhotos('ocean', undefined, true);
  expect(found.map(item => item.id)).toEqual(['openverse:by', 'openverse:sa']);
  expect(found[0]).toMatchObject({ attributionRequired: true, creator: 'Ana', license: 'BY 2.0' });
  expect(new URL(String(vi.mocked(fetch).mock.calls[1][0])).searchParams.get('license')).toBe('cc0,pdm,by,by-sa');
});

describe('stock media downloads', () => {
  it.each([['audio/x-wav; charset=binary', 'audio/wav', 'wav'], ['audio/mp4', 'audio/mp4', 'm4a'], ['audio/x-flac', 'audio/flac', 'flac'], ['application/ogg; codecs=vorbis', 'audio/ogg', 'ogg']])('imports the actual %s codec and its matching extension', async (reported, mime, extension) => {
    respond(new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': reported } }));
    const file = await downloadFreeAsset(asset);
    expect(file.name).toBe(`quiet-morning.${extension}`); expect(file.type).toBe(mime); expect(file.size).toBe(3);
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result as ArrayBuffer); reader.onerror = () => reject(reader.error); reader.readAsArrayBuffer(file); });
    expect(Array.from(new Uint8Array(bytes))).toEqual([1, 2, 3]);
  });
  it('uses catalogue format for a generic binary response', async () => {
    respond(new Response('audio', { headers: { 'Content-Type': 'application/octet-stream' } }));
    const file = await downloadFreeAsset(asset); expect(file.name).toBe('quiet-morning.mp3'); expect(file.type).toBe('audio/mpeg');
  });
  it('imports Wikimedia audio whose catalogue and response use the generic Ogg type', async () => {
    respond(new Response('OggS', { headers: { 'Content-Type': 'application/octet-stream' } }));
    const file = await downloadFreeAsset({ ...asset, source: 'Wikimedia Commons', mimeType: 'application/ogg', downloadUrl: 'https://media.example/track.ogg' });
    expect(file.name).toBe('quiet-morning.ogg'); expect(file.type).toBe('audio/ogg');
  });
  it('keeps generic Ogg responses out of the photo catalogue', async () => {
    const cancel = vi.fn(); respond(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': 'application/ogg' } }));
    await expect(downloadFreeAsset({ ...asset, kind: 'photo', mimeType: 'image/jpeg' })).rejects.toThrow('unsupported media format');
    expect(cancel).toHaveBeenCalledOnce();
  });
  it.each(['text/html', 'video/mp4'])('rejects %s returned instead of an audio asset before reading it', async type => {
    const cancel = vi.fn(); respond(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': type } }));
    await expect(downloadFreeAsset(asset)).rejects.toThrow('unsupported media format'); expect(cancel).toHaveBeenCalledOnce();
  });
  it('rejects empty and oversized stock without buffering an oversized body', async () => {
    respond(new Response('', { headers: { 'Content-Type': 'audio/mpeg' } }));
    await expect(downloadFreeAsset(asset)).rejects.toThrow('empty file');
    const cancel = vi.fn(); respond(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(501 * 1024 * 1024) } }));
    await expect(downloadFreeAsset(asset)).rejects.toThrow('too large'); expect(cancel).toHaveBeenCalledOnce();
  });
  it('stops a stalled stock download when the creator cancels', async () => {
    const cancel = vi.fn(), controller = new AbortController();
    respond(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': 'audio/mpeg' } }));
    const pending = downloadFreeAsset(asset, controller.signal); await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce()); controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' }); expect(cancel).toHaveBeenCalledOnce();
  });
  it('retains the existing proxy fallback when a provider blocks direct downloads', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://backend.example');
    const fetcher = vi.fn().mockRejectedValueOnce(new TypeError('blocked')).mockResolvedValueOnce(new Response('audio', { headers: { 'Content-Type': 'audio/mpeg' } })); vi.stubGlobal('fetch', fetcher);
    const file = await downloadFreeAsset(asset); expect(file.type).toBe('audio/mpeg');
    expect(String(fetcher.mock.calls[1][0])).toContain('/functions/v1/free-stock-assets?download=');
  });
});
