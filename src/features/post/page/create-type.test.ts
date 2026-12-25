import { describe, expect, it } from 'vitest';
import { isCreateType, isUploadPath } from './types';
import { typeOf } from './useCreateType';

type Form = Parameters<typeof typeOf>[1];
const form = (state: object = {}, computed: object = {}) => ({
  state: { liveMode: null, quiz: null, poll: null, media: [], ...state },
  computed: { hasVideo: false, hasAudio: false, hasImage: false, ...computed },
}) as unknown as Form;
const plain = { articleMode: false, comicMode: false };

describe('which type the create page is on', () => {
  it('follows what is in the post', () => {
    expect(typeOf(null, form(), plain)).toBe('post');
    expect(typeOf(null, form({}, { hasImage: true }), plain)).toBe('photos');
    expect(typeOf('post', form({}, { hasAudio: true }), plain)).toBe('song');
    expect(typeOf(null, form({ poll: {} }), plain)).toBe('poll');
    expect(typeOf(null, form({ liveMode: 'townhall' }), plain)).toBe('stage');
    expect(typeOf(null, form(), { articleMode: true, comicMode: false })).toBe('article');
  });

  it('keeps an empty pick, and a maker of its own whatever the post holds', () => {
    expect(typeOf('photos', form(), plain)).toBe('photos');
    expect(typeOf('story', form({}, { hasImage: true }), plain)).toBe('story');
  });

  it('is a Short only when it was picked and the video is short enough', () => {
    const video = (duration: number) => form({ media: [{ type: 'video', duration }] }, { hasVideo: true });
    expect(typeOf('short', video(30), plain)).toBe('short');
    expect(typeOf('short', video(600), plain)).toBe('video');
    expect(typeOf(null, video(30), plain)).toBe('video');
  });

  it('knows its own address and types', () => {
    expect(['/app/upload', '/upload', '/upload/'].every(isUploadPath)).toBe(true);
    expect(isUploadPath('/app/uploads')).toBe(false);
    expect(isCreateType('comic')).toBe(true);
    expect(isCreateType('moment')).toBe(false);
  });
});
