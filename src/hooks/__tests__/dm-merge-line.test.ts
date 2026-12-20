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
    ...mine, content: 'private', mediaUrls: [{ url: 'private' }], encMedia: { key: 'private' },
    original: { content: 'private' }, replyTo: { _id: 'other', content: 'private' },
  } as unknown as DmMessage;
  const ids = new Set([line._id]);
  const reply = { ...mine, _id: 'reply', content: 'ok', replyTo: line } as unknown as DmMessage;

  it('removes ordinary deletes and their quotes, including bulk and repeated deletes', () => {
    const deleted = deleteDmLines([line, reply], ids);
    expect(deleted).toEqual([{ ...reply, replyTo: null }]);
    expect(deleteDmLines(deleted, ids)).toEqual(deleted);
    expect(deleteDmLines([line, reply], new Set([line._id, reply._id]))).toEqual([]);
  });

  it('hides stale uploads and old deleted rows across pages without changing offsets', () => {
    const gone = { ...line, _id: 'gone', isDeleted: true };
    const pages = [
      { items: [line, reply], totalCount: 3, hasMore: true },
      { items: [gone], totalCount: 3, hasMore: true },
    ];
    expect(visibleDmLines(pages, ids)).toEqual([{ ...reply, replyTo: null }]);
    expect(nextMessagePage(pages)).toBe(2 / 30);
  });

  it('preserves the opened receipt and sanitized quote until explicitly deleted', () => {
    const opened = deleteDmLines([line, reply], ids, { mode: 'view', kind: 'image' });
    expect(visibleDmLines([{ items: opened, totalCount: 2, hasMore: false }], new Set())).toEqual(opened);
    expect(mergeDmLine(opened[0], line)).toEqual(opened[0]);
    expect(deleteDmLines(opened, ids)).toEqual([{ ...reply, replyTo: null }]);
    expect(opened[0].destruct?.marker).toBe(true);
    expect(opened[1].replyTo?.destruct?.marker).toBe(true);
    expect(JSON.stringify(opened)).not.toContain('private');
  });
});
