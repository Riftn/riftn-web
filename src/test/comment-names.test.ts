import { describe, expect, it } from 'vitest';
import { mapApiComment } from '@/lib/comment-mapper';

const row = (extra: object) => ({ id: 1, address: '0xabc', content: 'hi', createdAt: '2026-12-27T00:00:00Z', ...extra }) as unknown as Parameters<typeof mapApiComment>[0];

describe('who wrote a comment', () => {
  it('takes the name from the account row, as the app does: the author field only has the handle', () => {
    const comment = mapApiComment(row({ writor: { username: 'early' }, user: { username: 'early', displayName: 'early bird' } }));
    expect(comment.username).toBe('early');
    expect(comment.displayName).toBe('early bird');
  });
  it('has no name to show for someone who set none', () => {
    expect(mapApiComment(row({ writor: { username: 'aaron' }, user: { username: 'aaron' } })).displayName).toBeUndefined();
  });
});
