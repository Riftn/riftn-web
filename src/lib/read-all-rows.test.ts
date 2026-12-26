import { expect, it, vi } from 'vitest';
import { readAllRows } from './read-all-rows';

const list = (length: number) => Array.from({ length }, (_, id) => ({ id: String(id) }));
const reader = (rows: { id: string }[]) => vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }));

it('asks for one page when that is all there is', async () => {
  const read = reader(list(3));
  expect(await readAllRows(read, 10)).toHaveLength(3);
  expect(read.mock.calls).toEqual([[0, 9]]);
});

it('brings every row of a long list, in order, with pages side by side after the first', async () => {
  const rows = list(83);
  const read = reader(rows);
  expect(await readAllRows(read, 10)).toEqual(rows);
  expect(read.mock.calls.map(([from]) => from)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
});

it('keeps a row once when the list moves on while it is read', async () => {
  const pages = [[{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'c' }], [{ id: 'd' }]];
  const rows = await readAllRows(async from => ({ data: pages[from / 2] ?? [], error: null }), 2);
  expect(rows.map(row => row.id)).toEqual(['a', 'b', 'c', 'd']);
});

it('says so when a page fails', async () => {
  await expect(readAllRows(async from => ({ data: from ? null : list(2), error: from ? new Error('no') : null }), 2)).rejects.toThrow('no');
});
