import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/brainrot-feed', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/brainrot-feed')>();
  return { ...actual, openPlaylistShorts: vi.fn() };
});

import { playlistMedia, playPlaylistVideos } from '@/lib/playlist-play';
import { openPlaylistShorts } from '@/lib/brainrot-feed';

const labels = { untitled: 'Audio post', creator: 'Riftn creator' };

// Rows as the public playlist endpoint sends them: the post under `post`.
const song = (tokenId: number, extra: Record<string, unknown> = {}) => ({
  _id: `row-${tokenId}`,
  tokenId,
  post: {
    tokenId,
    postType: 'feed-audio',
    audioUrl: `feed-audio/${tokenId}-audio.mp3`,
    name: `Track ${tokenId}`,
    minter: '0xabc',
    minterDisplayName: 'nick',
    plansDetails: [],
    streamInfo: { isLockContent: false },
    ...extra,
  },
});
const video = (tokenId: number, extra: Record<string, unknown> = {}) => ({
  _id: `row-${tokenId}`,
  tokenId,
  post: { tokenId, postType: 'video', name: `Clip ${tokenId}`, minter: '0xabc', imageUrl: 'x.jpg', ...extra },
});

describe('playlistMedia', () => {
  it('turns music posts into corner player tracks, in order', () => {
    const { tracks, videos } = playlistMedia([song(1), song(2)], labels);
    expect(videos).toHaveLength(0);
    expect(tracks.map(t => t.tokenId)).toEqual(['1', '2']);
    expect(tracks[0].audioUrl).toMatch(/^https:\/\/.+feed-audio\/1-audio\.mp3$/);
    expect(tracks[0].title).toBe('Track 1');
  });

  it('splits videos from music and keeps each post once', () => {
    const { tracks, videos } = playlistMedia([video(3), song(1), video(3), video(4)], labels);
    expect(tracks).toHaveLength(1);
    expect(videos.map(v => v.id)).toEqual(['3', '4']);
    expect(videos[0].videoUrl).toBeTruthy();
  });

  it('leaves out paid, held, members-only, private and mature posts', () => {
    const { tracks, videos } = playlistMedia([
      song(1, { streamInfo: { isLockContent: true, lockContentAmount: 10 } }),
      song(2, { plansDetails: [{ id: 1 }] }),
      song(3, { visibility: 'followers' }),
      video(4, { contentRating: 'mature' }),
      video(5, { streamInfo: { isPayPerView: true } }),
      video(6, { transcodingStatus: 'pending' }),
    ], labels);
    expect(tracks).toHaveLength(0);
    expect(videos).toHaveLength(0);
  });

  it('plays videos as a fixed list from the first', () => {
    const { videos } = playlistMedia([video(7), video(8)], labels);
    playPlaylistVideos(videos);
    expect(openPlaylistShorts).toHaveBeenCalledWith(videos);
  });
});
