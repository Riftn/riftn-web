import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetDraftCacheForTests,
  clearDraft,
  commentDraftKey,
  loadDraft,
  saveDraft,
} from '@/lib/comment-draft-cache';

/**
 * The bug this store exists to stop: text typed into the composer surviving in
 * localStorage but under a key the composer never reads on its next open, so
 * the sheet comes back empty with the draft still on disk. The old shape keyed
 * on `tokenId:parentId` — one entry per reply target — and the composer only
 * ever opened on the top-level key.
 */
describe('comment draft cache', () => {
  beforeEach(() => {
    localStorage.clear();
    __resetDraftCacheForTests();
  });

  it('restores guest replies after reload without mixing posts or signed-in accounts', () => {
    const guest = commentDraftKey(undefined, '42');
    const account = commentDraftKey('ALICE', '42');
    saveDraft(guest, { text: '  guest reply\n', parentId: 'c1', parentUsername: 'ada' });
    saveDraft(account, { text: 'account reply' });
    __resetDraftCacheForTests();

    expect(loadDraft(commentDraftKey(null, '42'))).toMatchObject({ text: '  guest reply\n', parentId: 'c1' });
    expect(loadDraft(commentDraftKey('alice', '42'))?.text).toBe('account reply');
    expect(loadDraft(commentDraftKey(undefined, '43'))).toBeNull();
    expect(loadDraft(commentDraftKey('bob', '42'))).toBeNull();
  });

  it('gives a reply draft back on the next open, reply target and all', () => {
    saveDraft('42', { text: 'half a thought', parentId: 'c1', parentUsername: 'ada' });

    __resetDraftCacheForTests(); // as if the page had reloaded
    const draft = loadDraft('42');

    expect(draft?.text).toBe('half a thought');
    expect(draft?.parentId).toBe('c1');
    expect(draft?.parentUsername).toBe('ada');
  });

  it('keeps one draft per post, so changing reply target cannot orphan text', () => {
    saveDraft('42', { text: 'still writing', parentId: 'c1', parentUsername: 'ada' });
    saveDraft('42', { text: 'still writing', parentId: 'c2', parentUsername: 'grace' });

    expect(loadDraft('42')?.text).toBe('still writing');
    expect(loadDraft('42')?.parentId).toBe('c2');
    expect(Object.keys(JSON.parse(localStorage.getItem('dehub-comment-drafts-v2')!))).toEqual(['42']);
  });

  it('holds a GIF with no text, and drops an entry once the box is empty', () => {
    saveDraft('42', { text: '', gifUrl: 'https://giphy.test/a.gif' });
    expect(loadDraft('42')?.gifUrl).toBe('https://giphy.test/a.gif');

    saveDraft('42', { text: '   ' });
    expect(loadDraft('42')?.text).toBe('   ');

    saveDraft('42', { text: '' });
    expect(loadDraft('42')).toBeNull();
  });

  it('keeps posts apart and clears only the one that posted', () => {
    saveDraft('1', { text: 'first' });
    saveDraft('2', { text: 'second' });

    clearDraft('1');

    expect(loadDraft('1')).toBeNull();
    expect(loadDraft('2')?.text).toBe('second');
  });

  it('carries the old flat store over instead of dropping it on the floor', () => {
    localStorage.setItem(
      'dehub-comment-drafts',
      JSON.stringify({ '7': 'top level', '8:c9': 'a reply nobody could see' }),
    );

    expect(loadDraft('7')?.text).toBe('top level');
    const reply = loadDraft('8');
    expect(reply?.text).toBe('a reply nobody could see');
    expect(reply?.parentId).toBe('c9');
    expect(localStorage.getItem('dehub-comment-drafts')).toBeNull();
    __resetDraftCacheForTests();
    expect(loadDraft('8')).toMatchObject({ text: 'a reply nobody could see', parentId: 'c9' });
  });

  it('forgets a draft nobody came back to', () => {
    const ancient = Date.now() - 31 * 24 * 60 * 60 * 1000;
    localStorage.setItem(
      'dehub-comment-drafts-v2',
      JSON.stringify({ '5': { text: 'from last month', updatedAt: ancient } }),
    );

    expect(loadDraft('5')).toBeNull();
  });

  it('keeps other posts and accounts after a storage read fails', () => {
    const a = commentDraftKey('alice', 7);
    const b = commentDraftKey('bob', 9);
    saveDraft(a, { text: 'first' });
    __resetDraftCacheForTests();
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      saveDraft(b, { text: 'second' });
      expect(loadDraft(b)?.text).toBe('second');
    } finally {
      read.mockRestore();
    }
    saveDraft(b, { text: 'second edit' });
    __resetDraftCacheForTests();
    expect(loadDraft(a)?.text).toBe('first');
    expect(loadDraft(b)?.text).toBe('second edit');
  });

  it('merges a newer disk entry before saving a different draft', () => {
    saveDraft('7', { text: 'first' });
    const key = 'dehub-comment-drafts-v2';
    localStorage.setItem(key, JSON.stringify({ '9': { text: 'elsewhere', updatedAt: Date.now() } }));
    saveDraft('8', { text: 'second' });
    __resetDraftCacheForTests();
    expect(loadDraft('7')).toBeNull();
    expect(loadDraft('9')?.text).toBe('elsewhere');
  });

  it('keeps the legacy copy until the migrated drafts are durable', () => {
    localStorage.setItem('dehub-comment-drafts', JSON.stringify({ '7': 'unsent' }));
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    try {
      expect(loadDraft('7')?.text).toBe('unsent');
    } finally {
      write.mockRestore();
    }
    __resetDraftCacheForTests();
    expect(loadDraft('7')?.text).toBe('unsent');
    __resetDraftCacheForTests();
    expect(loadDraft('7')?.text).toBe('unsent');
  });

  it('replays a failed clear without losing another writer’s draft', () => {
    saveDraft('1', { text: 'sent' });
    saveDraft('2', { text: 'keep' });
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    try {
      clearDraft('1');
    } finally {
      write.mockRestore();
    }
    const key = 'dehub-comment-drafts-v2';
    const disk = JSON.parse(localStorage.getItem(key) ?? '{}');
    disk['3'] = { text: 'elsewhere', updatedAt: Date.now() };
    localStorage.setItem(key, JSON.stringify(disk));
    saveDraft('4', { text: 'new' });
    __resetDraftCacheForTests();
    expect(loadDraft('1')).toBeNull();
    expect(loadDraft('2')?.text).toBe('keep');
    expect(loadDraft('3')?.text).toBe('elsewhere');
    expect(loadDraft('4')?.text).toBe('new');
  });

  it('keeps unreadable data untouched across repeated edits until storage recovers', () => {
    const key = 'dehub-comment-drafts-v2';
    for (const raw of ['{', '[]', 'null', 'false', '']) {
      localStorage.setItem(key, raw);
      saveDraft('8', { text: 'edit' });
      saveDraft('8', { text: 'latest' });
      expect(localStorage.getItem(key)).toBe(raw);
      expect(loadDraft('8')?.text).toBe('latest');
    }
    localStorage.setItem(key, JSON.stringify({ '7': { text: 'keep', updatedAt: Date.now() } }));
    saveDraft('9', { text: 'new' });
    __resetDraftCacheForTests();
    expect(loadDraft('7')?.text).toBe('keep');
    expect(loadDraft('8')?.text).toBe('latest');
    expect(loadDraft('9')?.text).toBe('new');
  });
});
