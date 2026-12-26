import { describe, expect, it } from 'vitest';
import { foldPhotoFollowUps } from '@/lib/comment-photo-groups';
import type { ThreadedComment } from '@/lib/comment-threads';

const row = (id: string, over: Partial<ThreadedComment> = {}): ThreadedComment => ({
  id,
  wallet_address: '0xabc',
  username: 'mal',
  avatar: null,
  content: '',
  created_at: '2026-12-21T10:00:00.000Z',
  parent_id: null,
  updated_at: null,
  media_url: null,
  media_type: null,
  reactionCounts: {},
  likes: 0,
  dislikes: 0,
  myReaction: null,
  ...over,
});
const photo = (id: string, at: string, over: Partial<ThreadedComment> = {}) =>
  row(id, { media_url: `https://cdn/${id}.png`, media_type: 'image', created_at: at, parent_id: 'root', ...over });

describe('photos sent together', () => {
  it('folds bare photo replies from the same author into the comment they came with', () => {
    const root = row('root', { content: 'Look', media_url: 'https://cdn/root.png', media_type: 'image' });
    const other = row('other', { wallet_address: '0xdef', content: 'Nice', parent_id: 'root', created_at: '2026-12-21T10:05:00.000Z' });
    const { threads, photos } = foldPhotoFollowUps([{ comment: root, replies: [
      photo('p2', '2026-12-21T10:00:02.000Z'),
      photo('p3', '2026-12-21T10:00:04.000Z'),
      other,
    ] }]);
    expect(threads[0].replies.map((r) => r.id)).toEqual(['other']);
    expect(photos.get('root')?.map((r) => r.id)).toEqual(['p2', 'p3']);
  });

  it('folds into a reply that had photos, and leaves other people and late photos alone', () => {
    const root = row('root', { content: 'Bug' });
    const reply = photo('r1', '2026-12-21T11:00:00.000Z', { content: 'Here', wallet_address: '0xdef' });
    const { threads, photos } = foldPhotoFollowUps([{ comment: root, replies: [
      reply,
      photo('r2', '2026-12-21T11:00:03.000Z', { wallet_address: '0xDEF' }),
      photo('mine', '2026-12-21T11:00:05.000Z'),
      photo('late', '2026-12-21T12:00:00.000Z'),
    ] }]);
    expect(photos.get('r1')?.map((r) => r.id)).toEqual(['r2']);
    expect(threads[0].replies.map((r) => r.id)).toEqual(['r1', 'mine', 'late']);
  });

  it('keeps a comment without a photo and its replies as they were', () => {
    const thread = { comment: row('root', { content: 'Hi' }), replies: [photo('p', '2026-12-21T10:00:01.000Z')] };
    const { threads, photos } = foldPhotoFollowUps([thread]);
    expect(threads[0]).toBe(thread);
    expect(photos.size).toBe(0);
  });
});
