import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { openedPostTokenId } from '@/lib/post-cache';

it('finds the player of a post opened at its readable address', () => {
  const client = new QueryClient();
  client.setQueryData(['article-slug', 'snow-church'], { tokenId: 10930, articleSlug: 'snow-church' });
  expect(openedPostTokenId(client, 'snow-church')).toBe('10930');
  expect(openedPostTokenId(client, '10930')).toBe('10930');
  expect(openedPostTokenId(client, 'not-seen')).toBe('not-seen');
  expect(openedPostTokenId(client, null)).toBeNull();
});
