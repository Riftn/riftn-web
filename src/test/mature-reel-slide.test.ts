import { describe, expect, it } from 'vitest';
import { toReelShort } from '@/lib/profile-reel';
import { asViewerSlide, mapToShortVideo, matureSlideForReveal, videoItemToShort } from '@/lib/short-video';

const post = { tokenId: 42, postType: 'short', videoUrl: 'https://example.org/video.mp4', imageUrl: 'https://example.org/poster.jpg' };

describe('mature posts in Shorts', () => {
  it.each([false, true])('covers mature media in the Shorts feed and profile reel (paid=%s)', (paid) => {
    const row = { ...post, contentRating: 'mature', streamInfo: { isPayPerView: paid } };
    for (const short of [asViewerSlide(mapToShortVideo(row, 0)), toReelShort(row, 0)]) {
      expect(short).toMatchObject({ id: '42', reelPost: { kind: 'mature' }, videoUrl: '', thumbnail: '', gated: paid });
      expect(short?.hlsUrl).toBeUndefined();
      expect(matureSlideForReveal(short!)?.videoUrl).toBe(paid ? undefined : post.videoUrl);
    }
  });

  it('preserves the distinction between a playable standard video and a paid post', () => {
    expect(toReelShort(post, 0)?.videoUrl).toBe(post.videoUrl);
    expect(toReelShort(post, 0)?.reelPost).toBeUndefined();
    expect(toReelShort({ ...post, streamInfo: { isPayPerView: true } }, 0)?.reelPost?.kind).toBe('locked');
  });
});

it.each([
  { postType: 'live' }, { isBlocked: true }, { blockedYou: true },
  { isHidden: true }, { isLocked: true }, { is_ppv: true }, { plansDetails: [{}] },
  { streamInfo: { isPayPerView: true } }, { streamInfo: { isAddBounty: true } },
  { streamInfo: { isLockContent: true, lockContentAmount: 1 } },
  { visibility: 'followers' }, { visibility: 'direct' }, { transcodingStatus: 'pending' },
  { transcodingStatus: 'failed' },
  { postType: 'feed-images', streamInfo: { isPayPerView: true } }, { postType: 'feed-simple', isLocked: true },
])('keeps restricted mature posts out of inline playback: %j', flags => {
  const slide = toReelShort({ ...post, contentRating: 'mature', ...flags }, 0)!;
  expect(matureSlideForReveal(slide)).toBeUndefined();
});

it('keeps a seeded video covered until reveal and never restores a paid seed', () => {
  const seed = {
    id: '42', type: 'video', title: 'Clip', channel: 'Creator', videoUrl: post.videoUrl, contentRating: 'mature',
    thumbnail: '', duration: '0:10', channelAvatar: '', verified: false, views: '0', uploadedAgo: '1d ago',
  } as const;
  const slide = asViewerSlide(videoItemToShort(seed));
  expect(slide.videoUrl).toBe('');
  expect(matureSlideForReveal(slide)?.videoUrl).toBe(post.videoUrl);
  expect(matureSlideForReveal(asViewerSlide(videoItemToShort({ ...seed, isPPV: true })))).toBeUndefined();
});

it('opens mature photos, words and warned videos in place, covered until then', () => {
  const reveal = (flags: object) => {
    const slide = toReelShort({ ...post, contentRating: 'mature', ...flags }, 0)!;
    expect(slide).toMatchObject({ reelPost: { kind: 'mature' }, videoUrl: '', thumbnail: '' });
    expect(slide.imageUrls).toBeUndefined();
    return matureSlideForReveal(slide);
  };
  expect(reveal({ postType: 'feed-images' })).toMatchObject({ contentRating: 'mature', reelPost: { kind: 'photo' } });
  expect(reveal({ postType: 'feed-simple', description: 'Words' })).toMatchObject({ reelPost: { kind: 'text', text: 'Words' } });
  expect(reveal({ spoilerText: 'Blood' })?.videoUrl).toBe(post.videoUrl);
});

it('plays an audio post full screen behind its cover, and never a paid one', () => {
  const song = { tokenId: 7, postType: 'feed-audio', audioUrl: 'feed-audio/7-audio.mp3', description: 'New single', minterAvatarUrl: 'avatars/a.jpg' };
  const slide = toReelShort(song, 0)!;
  expect(slide).toMatchObject({ audioPost: true, description: 'New single', videoUrl: '' });
  expect(slide.soundtrackUrl).toMatch(/^https:.*7-audio\.mp3$/);
  expect(slide.imageUrls).toHaveLength(1);
  expect(slide.reelPost).toBeUndefined();
  expect(toReelShort({ ...song, isLocked: true }, 0)?.reelPost?.kind).toBe('locked');
});
