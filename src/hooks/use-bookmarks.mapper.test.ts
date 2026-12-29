import { describe, expect, it } from 'vitest';
import { bookmarkFeedItem } from './use-bookmarks';
import type { DeHubNFT } from '@/lib/api/dehub';

const row = (extra: Record<string, unknown>) => ({
  tokenId: 7, minter: '0x83ebe0d0064b452f321d841a474144979e000000', minterUsername: 'vigi', minterDisplayName: 'Vigi',
  createdAt: '2026-12-20T10:00:00.000Z', ...extra,
}) as unknown as DeHubNFT;

describe('bookmarkFeedItem', () => {
  it('keeps a saved song playable', () => {
    const item = bookmarkFeedItem(row({ postType: 'feed-audio', name: 'Trance', audioUrl: 'feed-audio/7-audio.mp3' }));
    expect(item).toMatchObject({ type: 'video', isAudio: true });
    expect((item as { audioUrl?: string }).audioUrl).toContain('feed-audio/7-audio.mp3');
  });

  it('keeps an article as an article', () => {
    expect(bookmarkFeedItem(row({ postType: 'feed-simple', name: 'Town hall', articleBody: '# Hi' })))
      .toMatchObject({ type: 'post', title: 'Town hall', articleBody: '# Hi' });
  });

  it('keeps the quoted post and the author handle', () => {
    expect(bookmarkFeedItem(row({ postType: 'feed-simple', description: 'look', isQuotePost: true, quotedPost: { tokenId: 3 } })))
      .toMatchObject({ isQuotePost: true, quotedPost: { tokenId: 3 }, author: { handle: 'vigi', name: 'Vigi' } });
  });

  it('draws photos and videos as photos and videos', () => {
    expect(bookmarkFeedItem(row({ postType: 'feed-images', imageUrls: ['images/7.jpg'] })).type).toBe('image');
    expect(bookmarkFeedItem(row({ postType: 'video' })).type).toBe('video');
    expect(bookmarkFeedItem(row({ postType: 'short' })).type).toBe('video');
  });
});
