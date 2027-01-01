import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mapNFTToVideoItem } from '@/hooks/use-dehub-feed';

const source = readFileSync(resolve(__dirname, '../components/app/feeds/HomeFeed.tsx'), 'utf8');

describe('boosted home-feed placement', () => {
  it('keeps the boost in the featured slot only on the default home feed', () => {
    expect(source).toContain(
      'const boostedPostId = isDefaultHomeView && boostSlot ? String(boostSlot.tokenId) : undefined;',
    );
    expect(source.indexOf('{pinnedItem && (')).toBeLessThan(source.indexOf('{renderFeedWithShorts()}'));
  });

  it('draws a boosted live as a playing live card, not a text post', () => {
    const mapper = source.slice(source.indexOf('function nftToFeedItem'));
    const toVideo = mapper.indexOf("nftPostType === 'live'");
    expect(toVideo).toBeGreaterThan(-1);
    expect(toVideo).toBeLessThan(mapper.indexOf("type: 'post'"));

    const item = mapNFTToVideoItem({
      tokenId: 1, postType: 'live', name: 'On air', imageUrls: [],
      stream: { _id: 's1', status: 'LIVE', isActive: true, provider: 'mediamtx', playbackId: 'p1', thumbnail: 'live/thumbnails/s1.jpg' },
    } as never, 0);
    expect(item).toMatchObject({ isLivePost: true, isLiveNow: true, liveStreamId: 's1' });
    expect(item.thumbnail).toContain('live/thumbnails/s1.jpg');
    expect(item.livePlaybackUrls?.[0]).toContain('p1');
  });
});
