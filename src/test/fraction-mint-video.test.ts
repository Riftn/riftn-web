import { describe, expect, it } from 'vitest';
import { separateUserContent } from '@/hooks/use-dehub-profile';
import { mapNFTToFeedItem } from '@/lib/nft-to-feed-item';

describe('video display after minting fractions', () => {
  const post = { tokenId: 42, status: 'signed', postType: 'video', videoUrl: 'videos/42.mp4', imageUrl: 'cover.jpg' };
  const minted = { ...post, status: 'minted', supply: 1000, postType: null, videoUrl: undefined, videoExt: 'mp4' };

  it('keeps the same playable file when only the extension and cover remain', () => {
    const before = separateUserContent([post as never]).videos[0];
    const after = separateUserContent([minted as never]);
    expect(before.videoUrl).toContain('/videos/42.mp4');
    expect(after.images).toHaveLength(0);
    expect(after.videos[0].videoUrl).toBe(before.videoUrl);
    expect(mapNFTToFeedItem(minted as never)).toMatchObject({ type: 'video', videoUrl: before.videoUrl });
  });

  it('leaves explicit image posts and covers without video metadata alone', () => {
    for (const row of [{ ...minted, postType: 'feed-images' }, { ...minted, videoExt: undefined }]) {
      expect(separateUserContent([row as never]).images).toHaveLength(1);
      expect(mapNFTToFeedItem(row as never).type).toBe('image');
    }
  });
});
