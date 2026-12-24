import { visibleDmLines, nextMessagePage } from '@/lib/dm-head';
import { deleteDmLines } from '@/lib/dm-deletion';
import { describe, expect, it } from 'vitest';
import { mergeDmLine } from '../use-messages';
import type { DmMessage } from '@/lib/api/dehub/dm';

const mine = {
  _id: 'temp-1', author: 'me', msgType: 'media', content: '', mediaUrls: [],
  sender: { _id: 'u1', username: 'mal', address: '0xabc', displayName: 'Mal', avatarImageUrl: 'https://a/p.jpg' },
} as unknown as DmMessage;

describe('mergeDmLine', () => {
  it('keeps your name, picture and side when the upload answer names the sender by id only', () => {
    const answer = { ...mine, _id: 'srv1', author: 'other', sender: { _id: 'u1', username: '', address: '', displayName: '', avatarImageUrl: '' } } as DmMessage;
    const merged = mergeDmLine(mine, answer);
    expect(merged.author).toBe('me');
    expect(merged.sender.displayName).toBe('Mal');
    expect(merged.sender.avatarImageUrl).toBe('https://a/p.jpg');
    expect(merged._id).toBe('srv1');
  });

  it('takes a full sender from the server', () => {
    const answer = { ...mine, sender: { ...mine.sender, displayName: 'Mal E' } } as DmMessage;
    expect(mergeDmLine(mine, answer).sender.displayName).toBe('Mal E');
  });
});

describe('DM deletion', () => {
  const line = {
    ...mine, _id: 'server-1', content: 'private', mediaUrls: [{ url: 'private' }], encMedia: { key: 'private' },
    original: { content: 'private' }, replyTo: { _id: 'other', content: 'private' },
  } as unknown as DmMessage;
  const ids = new Set([line._id]);
  const reply = { ...mine, _id: 'reply', content: 'ok', replyTo: line } as unknown as DmMessage;

  it('keeps one safe marker across echoes and late uploads', () => {
    const deleted = deleteDmLines([line, reply], ids, false);
    expect(deleted).toHaveLength(2);
    expect(deleted[0]).toMatchObject({ _id: line._id, author: 'me', isDeleted: true, content: '', mediaUrls: [] });
    expect(deleted[1]).toMatchObject({ content: 'ok', replyTo: null });
    expect(JSON.stringify(deleted)).not.toContain('private');
    expect(deleteDmLines(deleted, ids, false)).toEqual(deleted);
    expect(mergeDmLine(deleted[0], line)).toEqual(deleted[0]);
  });

  it('redacts stale copies across pages while local hiding still removes the row', () => {
    const pages = [
      { items: [line, reply], totalCount: 3, hasMore: true },
      { items: [{ ...line, isDeleted: true }], totalCount: 3, hasMore: true },
    ];
    const visible = visibleDmLines(pages, new Set());
    expect(visible).toHaveLength(2);
    expect(visible[0]).toMatchObject({ isDeleted: true, content: '', mediaUrls: [] });
    expect(JSON.stringify(visible)).not.toContain('private');
    expect(visibleDmLines([pages[0]], new Set(), ids)).toEqual(visible);
    expect(visibleDmLines(pages, ids)).toEqual([{ ...reply, replyTo: null }]);
    expect(nextMessagePage(pages)).toBe(2 / 30);
  });

  it('hides for me and keeps the opened photo marker distinct', () => {
    expect(deleteDmLines([line], ids, true)).toEqual([]);
    const opened = deleteDmLines([line, reply], ids, false, { mode: 'view', kind: 'image' });
    expect(opened[0].destruct?.marker).toBe(true);
    expect(opened[1].replyTo?.destruct?.marker).toBe(true);
    expect(JSON.stringify(opened)).not.toContain('private');
  });
});
