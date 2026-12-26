import { expect, it } from 'vitest';
import { layPages, MOST_CARDS, MOST_TILES, searchPage } from './search-results';

type Row = { id: string; handle: string; at: number };
const row = (id: string, at: number, handle = `@${id}`): Row => ({ id, handle, at });
const keys = (r: Row) => [r.id, r.handle];
const newest = (rows: Row[]) => [...rows].sort((a, b) => b.at - a.at);
const ids = (rows: Row[]) => rows.map((r) => r.id);

it('puts a new page below the posts on screen, however new its posts are', () => {
  const first = [row('a', 5), row('b', 9)];
  const before = ids(layPages([first], keys, newest));
  const after = ids(layPages([first, [row('c', 7), row('d', 99)]], keys, newest));
  expect(before).toEqual(['b', 'a']);
  expect(after).toEqual(['b', 'a', 'd', 'c']);
});

it('shows a row once, also when it comes back under another id', () => {
  const pages = [[row('a', 1)], [row('a', 1), row('b', 2)], [row('x', 3, '@b'), row('c', 4)]];
  expect(ids(layPages(pages, keys, (rows) => rows))).toEqual(['a', 'b', 'c']);
});

it('reads on where the page before stopped', () => {
  for (const most of [MOST_CARDS, MOST_TILES]) {
    let next = 0;
    for (let n = 1; n <= 8; n += 1) {
      const { page, limit } = searchPage(n, most);
      expect((page - 1) * limit).toBe(next);
      expect(limit).toBeLessThanOrEqual(most);
      next += limit;
    }
  }
  expect([1, 2, 3, 4].map((n) => searchPage(n, MOST_TILES).limit)).toEqual([15, 15, 30, 60]);
});
