import { describe, expect, it } from 'vitest';
import { currentMediaUrl, isOwnMediaUrl, ownMediaPath, RIFTN_MEDIA_BASE, SPACES_CDN_BASE } from '@/lib/api/cdn-base';
import { directSpacesUrl, SPACES_DIRECT_BASE } from '@/lib/media-cdn';
import { buildAvatarUrl, buildHlsUrl, cdnImage, cdnImageSource } from '@/lib/media-url';
import { MEDIA_ORIGIN, onMedia, RIFTN_MEDIA_ORIGIN, SPACES_ORIGIN } from '../../../server/media-origin.js';
import { DEHUB_CDN_BASE } from '@/lib/api/dehub/core';

describe('our two media addresses', () => {
  it('treats a file on either address as ours, and nothing else', () => {
    expect(ownMediaPath(`${RIFTN_MEDIA_BASE}videos/1.mp4`)).toBe('videos/1.mp4');
    expect(ownMediaPath(`${SPACES_CDN_BASE}videos/1.mp4`)).toBe('videos/1.mp4');
    expect(isOwnMediaUrl('https://media.riftn.com.evil.example/videos/1.mp4')).toBe(false);
    expect(isOwnMediaUrl(undefined)).toBe(false);
  });

  it('reads pictures, faces and playlists from media.riftn.com links', () => {
    const photo = `${RIFTN_MEDIA_BASE}feed-images/a.jpg`;
    expect(cdnImage(photo, { width: 300 })).toBe(`${photo}.w400.webp`);
    expect(cdnImageSource(`${photo}.w400.webp`)).toBe(photo);
    expect(buildHlsUrl(`${RIFTN_MEDIA_BASE}videos/1/hls/2/master.m3u8`)).toBe(`${RIFTN_MEDIA_BASE}videos/1/hls/2/master.m3u8`);
    expect(buildAvatarUrl('0xabc', `${RIFTN_MEDIA_BASE}avatars/0xabc.jpg`, 100)).toMatch(/^https:\/\/media\.riftn\.com\/avatars\/0xabc\.jpg\.w160\.webp/);
    expect(directSpacesUrl(photo)).toBe(`${SPACES_DIRECT_BASE}feed-images/a.jpg`);
  });

  it('never sends a media.riftn.com link back to the old address', () => {
    expect(currentMediaUrl(`${RIFTN_MEDIA_BASE}videos/1.mp4`)).toBe(`${RIFTN_MEDIA_BASE}videos/1.mp4`);
  });

  it('uses the same addresses in the app and at the edge', () => {
    expect(`${MEDIA_ORIGIN}/`).toBe(DEHUB_CDN_BASE);
    expect(`${SPACES_ORIGIN}/`).toBe(SPACES_CDN_BASE);
    expect(`${RIFTN_MEDIA_ORIGIN}/`).toBe(RIFTN_MEDIA_BASE);
    expect(onMedia(`${RIFTN_MEDIA_BASE}avatars/a.jpg`, '/avatars/')).toBe(true);
    expect(onMedia(`${RIFTN_MEDIA_BASE}videos/a.mp4`, '/avatars/')).toBe(false);
  });
});
