import { dmDeletions, reconcileDmLines } from '../dm-deletion';
import { describe, expect, it } from 'vitest';
import type { DmMessage } from '@/lib/api/dehub/dm';
import { messageHistoryItems, mergeMessageHead, needsMessageHistoryRecovery, nextMessagePage, markRecentlySent, type MessageHistory, type MessagePage } from '../dm-head';

const message = (id: string, second: number, extra = {}): DmMessage => ({
  _id: id, createdAt: new Date(second * 1000).toISOString(), isRead: false, ...extra,
} as DmMessage);
const page = (items: DmMessage[], hasMore = true): MessagePage => ({ items, hasMore, totalCount: items.length });
const history = (...pages: MessagePage[]): MessageHistory => ({ pages, pageParams: pages.map((_, i) => i) });

it('keeps completed voice media when an earlier pending page arrives', () => {
  const ready = message('voice', 1, { msgType: 'voice', voiceDuration: 320, uploadStatus: 'success',
    mediaUrls: [{ url: 'recording' }], encMedia: { kind: 'audio' } });
  const pending = message('voice', 1, { msgType: 'voice', uploadStatus: 'pending', mediaUrls: [] });
  const refresh = (item: DmMessage) => mergeMessageHead(history(page([ready])), page([item]), 2000).pages[0].items[0];
  expect(refresh(pending)).toMatchObject(ready);
  expect(refresh({ ...pending, isDeleted: true }).mediaUrls).toEqual([]);
});

describe('bounded message recovery', () => {
  it('preserves displaced history, pending sends and confirmed read receipts', () => {
    const old = history(page([message('temp-send', 6), message('a', 5, { isRead: true }), message('b', 4)]), page([message('c', 3), message('d', 2)]));
    const next = mergeMessageHead(old, page([message('new', 6), message('a', 5, { content: 'edited' })]), 7000);
    expect(messageHistoryItems(next.pages).map(m => m._id)).toEqual(['new', 'temp-send', 'a', 'b', 'c', 'd']);
    expect(next.pages[0].items.find(m => m._id === 'a')).toMatchObject({ content: 'edited', isRead: true });
    expect(next.pageParams).toEqual(old.pageParams);
  });

  it('removes a missing row in the returned window, preserving a socket event received during the request', () => {
    const old = history(page([message('raced', 9), message('deleted', 7), message('a', 6), message('old', 1)]));
    const next = mergeMessageHead(old, page([message('a', 6)]), 8000);
    expect(messageHistoryItems(next.pages).map(m => m._id)).toEqual(['raced', 'a', 'old']);
  });

  it('deduplicates overlapping pages and calculates the actual persisted offset', () => {
    const pages = [page([message('a', 3), message('temp-send', 4)]), page([message('a', 3), message('b', 2)])];
    expect(nextMessagePage(pages)).toBe(2 / 30);
    expect(messageHistoryItems(pages).map(m => m._id)).toEqual(['a', 'temp-send', 'b']);
    expect(nextMessagePage([page([message('a', 1)], false)])).toBeUndefined();
  });

  it('requests ordinary history recovery for a burst larger than the head window', () => {
    const old = history(page([message('old', 1)]));
    expect(needsMessageHistoryRecovery(old, page([message('new', 50)]))).toBe(true);
    expect(needsMessageHistoryRecovery(old, page([message('new', 50), message('old', 1)]))).toBe(false);
  });

  it('clears an authoritative empty thread while preserving pending sends', () => {
    const old = history(page([message('temp-send', 2), message('deleted', 1)]));
    expect(messageHistoryItems(mergeMessageHead(old, page([], false), 3000).pages).map(m => m._id)).toEqual(['temp-send']);
  });

  it('removes stale cached history when the server returns the complete remaining thread', () => {
    const old = history(page([message('a', 3)]), page([message('deleted-old', 1)]));
    expect(messageHistoryItems(mergeMessageHead(old, page([message('a', 3)], false), 4000).pages).map(m => m._id)).toEqual(['a']);
  });

  it('keeps a just-sent reply that a head fetched before its save does not have yet', () => {
    // Sent at 5s (server clock) but the poll started at 7s by this clock, so
    // the time check alone would drop it.
    markRecentlySent('sent-reply');
    const old = history(page([message('sent-reply', 5), message('a', 4)]));
    const next = mergeMessageHead(old, page([message('a', 4)], false), 7000);
    expect(messageHistoryItems(next.pages).map(m => m._id)).toEqual(['sent-reply', 'a']);
  });
});

it('keeps a deletion received during refresh over a stale head and older quotes', () => {
  const target = message('gone', 2, { content: 'private' });
  const old = history(page([{ ...target, isDeleted: true, content: '' }]),
    page([message('reply', 1, { replyTo: target })]));
  const next = mergeMessageHead(old, page([target]), 3000);
  expect(next.pages[0].items[0]).toMatchObject({ isDeleted: true, content: '' });
  expect(JSON.stringify(next)).not.toContain('private');
});

it('redacts stale pages on remount and keeps a local hide scoped to its account', () => {
  const client = {};
  const ids = dmDeletions(client, 'Alice', 'thread');
  ids.hidden.add('hidden');
  reconcileDmLines([message('gone', 1, { isDeleted: true })], ids);
  const stale = [message('gone', 1, { content: 'private' }), message('hidden', 2)];
  const restored = reconcileDmLines(stale, dmDeletions(client, 'alice', 'thread'));
  expect(restored).toMatchObject([{ _id: 'gone', content: '', isDeleted: true }]);
  expect(reconcileDmLines(stale, dmDeletions(client, 'bob', 'thread'))).toEqual(stale);
  expect(reconcileDmLines(stale, dmDeletions(client, 'Alice', 'other'))).toEqual(stale);
});
