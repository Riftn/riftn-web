import { describe, expect, it } from 'vitest';
import { toOpenedShort, toReelShort } from '@/lib/profile-reel';
import { asViewerSlide, mapToShortVideo, matureSlideForReveal, videoItemToShort } from '@/lib/short-video';

const post = { tokenId: 42, postType: 'short', videoUrl: 'https://example.org/video.mp4', imageUrl: 'https://example.org/poster.jpg' };

describe('mature posts in Shorts', () => {
  it.each([false, true])('covers mature media in the Shorts feed and profile reel (paid=%s)', (paid) => {
    const row = { ...post, contentRating: 'mature', streamInfo: { isPayPerView: paid } };
    for (const short of [asViewerSlide(mapToShortVideo(row, 0)), toReelShort(row, 0)]) {
      expect(short).toMatchObject({ id: '42', reelPost: { kind: 'mature' }, videoUrl: '', thumbnail: '', gated: paid });
      expect(short?.hlsUrl).toBeUndefined();
      if (!paid) expect(matureSlideForReveal(short!)?.videoUrl).toBe(post.videoUrl);
    }
  });

  it('preserves the distinction between a playable standard video and a paid post', () => {
    expect(toReelShort(post, 0)?.videoUrl).toBe(post.videoUrl);
    expect(toReelShort(post, 0)?.reelPost).toBeUndefined();
    expect(toReelShort({ ...post, streamInfo: { isPayPerView: true } }, 0)?.reelPost?.kind).toBe('locked');
  });
});

const paid = { isPayPerView: true, payPerViewAmount: 5, payPerViewTokenSymbol: 'DHB' };
const mature = (flags: object) => toReelShort({ ...post, contentRating: 'mature', ...flags }, 0);

it.each([
  ['paid', { streamInfo: paid }, 'isPPV'],
  ['held', { streamInfo: { isLockContent: true, lockContentAmount: 10 } }, 'isLocked'],
  ['paid photo', { postType: 'feed-images', streamInfo: paid }, 'isPPV'],
  ['paid words', { postType: 'feed-simple', description: 'Secret', streamInfo: paid }, 'isPPV'],
])('opens a mature %s post on its own lock, in place and without its media', (_name, flags, key) => {
  const cover = mature(flags)!;
  expect(cover.reelPost).toEqual({ kind: 'mature' });
  const open = matureSlideForReveal(cover)!;
  expect(open).toMatchObject({ videoUrl: '', reelPost: { kind: 'locked', gate: { tokenId: '42', [key]: true } } });
  expect(open.reelPost?.text).toBeUndefined();
  expect(matureSlideForReveal(mature({ ...flags, isUnlocked: true })!)?.reelPost?.kind).not.toBe('locked');
});

it.each([
  { visibility: 'followers' }, { transcodingStatus: 'pending' }, { streamInfo: { isAddBounty: true } },
  { isHidden: true, isOwner: true }, { plansDetails: [{ alreadySubscribed: true }] },
])('plays a mature video in place: %j', flags => {
  expect(matureSlideForReveal(mature(flags)!)).toMatchObject({ videoUrl: post.videoUrl });
});

it.each([{ isBlocked: true }, { blockedYou: true }, { isHidden: true }, { isDeleted: true }])('keeps a withheld mature post closed: %j', flags => {
  const cover = mature(flags)!;
  expect(cover).toMatchObject({ videoUrl: '', reelPost: { kind: 'mature', closed: true } });
  expect(matureSlideForReveal(cover)).toBeUndefined();
  expect(toOpenedShort({ ...post, contentRating: 'mature', ...flags }, true)).toBeNull();
});

it('opens a post on the row fetched after it is paid for', () => {
  const row = { ...post, contentRating: 'mature', streamInfo: paid };
  expect(toOpenedShort(row)?.reelPost?.kind).toBe('locked');
  expect(toOpenedShort(row, true)).toMatchObject({ videoUrl: post.videoUrl, contentRating: 'mature', gated: true });
  expect(toOpenedShort(row, true)?.reelPost).toBeUndefined();
});

it('gives a mature replay its slide and a stream on air none', () => {
  expect(mature({ postType: 'live', videoUrl: undefined, stream: { status: 'LIVE' } })).toBeNull();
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
