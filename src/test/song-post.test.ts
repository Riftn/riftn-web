import { describe, expect, it, vi } from 'vitest';
import { mapToVideoItem, type UnifiedFeedItem } from '@/hooks/use-unified-feed';
import { mapNFTToVideoItem } from '@/lib/music-feed-items';
import type { DeHubNFT } from '@/lib/api/dehub';

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({}) }));

const song = {
  tokenId: 42, name: 'Song', minter: 'artist', createdAt: '2026-01-01T00:00:00Z',
  postType: 'feed-audio', media_url: '/feed-audio/42.mp3',
};

for (const [view, map] of [
  ['Home', (row: unknown) => mapToVideoItem(row as UnifiedFeedItem, 0)],
  ['Music', (row: unknown) => mapNFTToVideoItem(row as DeHubNFT, 0)],
] as const) {
  describe(view + ' song posts', () => {
    it('passes a legacy file path to the audio player', () => {
      expect(map(song)).toMatchObject({
        isAudio: true,
        audioUrl: 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/feed-audio/42.mp3',
      });
    });

    it('prefers the supplied audio URL and keeps its query string', () => {
      const audioUrl = 'https://example.test/song.mp3?part=1';
      expect(map({ ...song, postType: 'audio', audioUrl, videoUrl: 'other.mp3' }).audioUrl).toBe(audioUrl);
    });

    it('leaves video posts out of the audio player', () => {
      expect(map({ ...song, postType: 'video' }).audioUrl).toBeUndefined();
    });
  });
}
