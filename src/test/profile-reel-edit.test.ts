import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { applyOptimisticEdit } from '@/lib/optimistic-edit';
import { toReelShorts } from '@/lib/profile-reel';

it.each(['safe', 'mature'] as const)('keeps a neighbouring %s video unchanged when its row ID matches the edited token', (rating) => {
  const client = new QueryClient();
  const key = ['dehub-user-content', 'creator', 'viewer'];
  const video = { postType: 'video', videoUrl: 'https://example.org/clip.mp4', contentRating: rating };
  const neighbour = { ...video, tokenId: 71, id: '42' };
  const feed = { pages: [{ data: [{ ...video, tokenId: 42, id: '8' }, neighbour] }], pageParams: [1] };
  client.setQueryData(key, feed);

  const contentRating = rating === 'safe' ? 'mature' : 'safe';
  applyOptimisticEdit(client, 42, {
    name: 'Edited', description: '', categories: [], commentsDisabled: false, contentRating,
    forKids: false, shopLinks: [], shopListingCount: 0, spoilerText: '',
  });

  const rows = client.getQueryData<typeof feed>(key)!.pages[0].data;
  const slides = toReelShorts(rows);
  expect(slides.map(slide => [slide.id, slide.reelPost?.kind])).toEqual([
    ['42', contentRating === 'mature' ? 'mature' : undefined],
    ['71', rating === 'mature' ? 'mature' : undefined],
  ]);
  expect(rows[1]).toEqual(neighbour);
});

it('still updates mapped cards that only carry the token in id', () => {
  const client = new QueryClient();
  const key = ['dehub-feed', 'shorts'];
  const feed = { pages: [{ items: [{ id: '42', contentRating: 'safe' }] }], pageParams: [1] };
  client.setQueryData(key, feed);
  applyOptimisticEdit(client, 42, {
    name: 'Edited', description: '', categories: [], commentsDisabled: false, contentRating: 'mature',
    forKids: false, shopLinks: [], shopListingCount: 0, spoilerText: '',
  });
  expect(client.getQueryData<typeof feed>(key)!.pages[0].items[0].contentRating).toBe('mature');
});
