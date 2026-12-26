import { describe, expect, it } from 'vitest';
import { joinNewest } from './two-lists';

const at = (row: number) => row;
const join = (first: [number[], boolean], second: [number[], boolean]) =>
  joinNewest({ rows: first[0], more: first[1] }, { rows: second[0], more: second[1] }, at);

describe('joinNewest', () => {
  it('puts two finished lists in one order', () => {
    expect(join([[9, 5, 1], false], [[7, 3], false])).toEqual({ rows: [9, 7, 5, 3, 1], next: null });
  });

  it('holds back rows older than a list has been read, and names that list', () => {
    expect(join([[9, 5, 1], true], [[8, 7, 6], true])).toEqual({ rows: [9, 8, 7, 6], next: 'second' });
    expect(join([[9, 8, 7], true], [[6, 2], false])).toEqual({ rows: [9, 8, 7], next: 'first' });
  });

  it('only ever adds rows at the end when a page lands', () => {
    const before = join([[9, 5, 1], true], [[8, 7, 6], true]).rows;
    const after = join([[9, 5, 1], true], [[8, 7, 6, 4, 3, 2], true]).rows;
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toEqual([9, 8, 7, 6, 5, 4, 3, 2]);
  });

  it('shows what there is while the other list has nothing yet', () => {
    expect(join([[9, 5], true], [[], true])).toEqual({ rows: [9, 5], next: 'first' });
    expect(join([[], false], [[4, 2], true])).toEqual({ rows: [4, 2], next: 'second' });
  });
});
