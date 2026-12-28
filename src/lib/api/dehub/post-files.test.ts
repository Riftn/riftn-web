import { describe, expect, it, vi } from 'vitest';
import { cleanFilePrice, MAX_FILE_PRICE, postFileKey, postFilesReady, shownAs } from './post-files';
import { apiCall } from './core';

vi.mock('./core', () => ({ apiCall: vi.fn() }));

describe('cleanFilePrice', () => {
  it('keeps whole tokens and reads empty or zero as free', () => {
    expect(cleanFilePrice('25')).toBe('25');
    expect(cleanFilePrice('1,250 ')).toBe('1250');
    expect(cleanFilePrice('0')).toBe('');
    expect(cleanFilePrice('007')).toBe('7');
    expect(cleanFilePrice('abc')).toBe('');
  });
  it('stops at the ceiling', () => {
    expect(cleanFilePrice('9999999')).toBe(String(MAX_FILE_PRICE));
  });
});

it('keeps what one account owns apart from the next', () => {
  expect(postFileKey('9', '0xAB')).toEqual(postFileKey('9', '0xab'));
  expect(postFileKey('9', '0xab')).not.toEqual(postFileKey('9', null));
});

describe('postFilesReady', () => {
  const refuse = (message: string, httpStatus?: number) =>
    vi.mocked(apiCall).mockRejectedValueOnce(Object.assign(new Error(message), { httpStatus }));

  it('is off while the server has no such route', async () => {
    refuse('Cannot GET /api/post-files/0', 404);
    expect(await postFilesReady()).toBe(false);
  });
  it('is on once the server answers about the post', async () => {
    vi.mocked(apiCall).mockResolvedValueOnce({ result: { price: 0 } });
    expect(await postFilesReady()).toBe(true);
    refuse('Post not found', 404);
    expect(await postFilesReady()).toBe(true);
  });
  it('stays off when the server is down or cannot be reached', async () => {
    refuse('Bad gateway', 502);
    expect(await postFilesReady()).toBe(false);
    refuse('Failed to fetch');
    expect(await postFilesReady()).toBe(false);
  });
});

describe('shownAs', () => {
  it('knows pictures and videos by type, or by name when the type is missing', () => {
    expect(shownAs('a.png', 'image/png')).toBe('image/png');
    expect(shownAs('clip.MOV', '')).toBe('video/quicktime');
    expect(shownAs('photo.jpg', 'application/octet-stream')).toBe('image/jpeg');
  });
  it('leaves everything else a file', () => {
    expect(shownAs('book.pdf', 'application/pdf')).toBeNull();
    expect(shownAs('art.psd', 'image/vnd.adobe.photoshop')).toBeNull();
    expect(shownAs('noending')).toBeNull();
  });
});
