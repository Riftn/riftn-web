import { describe, expect, it } from 'vitest';
import { MAX_VIDEO_SET_EXTRAS, moveExtra, postVideoSet, videoSetIds } from '../video-set';
import { videoSlideSource } from '../video-slide';

describe('video set', () => {
  it('keeps the ids the server gave back, once each, at most three', () => {
    expect(videoSetIds(['12', 13, undefined, 'x', 12, 0, -4, 14, 15])).toEqual([12, 13, 14]);
    expect(MAX_VIDEO_SET_EXTRAS).toBe(3);
  });

  it('moves an extra video one place and ignores moves off the ends', () => {
    expect(moveExtra(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveExtra(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    const same = ['a', 'b'];
    expect(moveExtra(same, 0, -1)).toBe(same);
    expect(moveExtra(same, 1, 1)).toBe(same);
  });

  it('reads a post\'s set, or nothing for a post without one', () => {
    expect(postVideoSet({ videoSet: [5, 6] })).toEqual([5, 6]);
    expect(postVideoSet({ videoSet: [] })).toBeUndefined();
    expect(postVideoSet({})).toBeUndefined();
    expect(postVideoSet(null)).toBeUndefined();
  });

  it('swaps only the picture and the file for a slide', () => {
    const source = videoSlideSource({ tokenId: 88, imageUrl: 'images/88.jpg', videoDuration: 75 } as unknown as Parameters<typeof videoSlideSource>[0]);
    expect(source.playbackId).toBe('88');
    expect(source.videoUrl).toContain('videos/88.mp4');
    expect(source.duration).toBe('1:15');
    expect(Object.keys(source)).not.toContain('id');
    expect(Object.keys(source)).not.toContain('likeCount');
  });
});
