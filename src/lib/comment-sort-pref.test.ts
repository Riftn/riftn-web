// @vitest-environment jsdom
import { test, expect, beforeEach } from 'vitest';
import { readCommentSort, saveCommentSort } from './comment-sort-pref';

beforeEach(() => window.localStorage.clear());

test('opens on Recent until the reader picks another order', () => {
  expect(readCommentSort()).toBe('recent');
});

test('keeps the last pick for the next post', () => {
  saveCommentSort('oldest');
  expect(readCommentSort()).toBe('oldest');
  saveCommentSort('liked');
  expect(readCommentSort()).toBe('liked');
});

test('ignores a junk value', () => {
  window.localStorage.setItem('riftn.commentSort.v1', 'random');
  expect(readCommentSort()).toBe('recent');
});
