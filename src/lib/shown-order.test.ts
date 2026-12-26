import { describe, expect, it } from 'vitest';
import { keepShownOrder } from './shown-order';
import { interleaveShorts } from './shorts-photos';
import { brickShape, packBricks } from './shorts-bricks';

const id = (item: { id: string }) => item.id;
const ids = (list: { id: string }[]) => list.map(id).join(' ');
const items = (text: string) => text.split(' ').filter(Boolean).map((value) => ({ id: value }));

describe('keepShownOrder', () => {
  it('returns the list as it is when nothing has been shown', () => {
    expect(ids(keepShownOrder([], items('a b c'), id))).toBe('a b c');
  });

  it('keeps shown items in their shown order and puts new ones after them', () => {
    // A photo page landed late: p3 slots in between v3 and v4 in the mixed list.
    expect(ids(keepShownOrder(['v1', 'p1', 'v2', 'p2', 'v3', 'v4'], items('v1 p1 v2 p2 v3 p3 v4 p4'), id)))
      .toBe('v1 p1 v2 p2 v3 v4 p3 p4');
  });

  it('drops shown items that are no longer in the list and never repeats one', () => {
    expect(ids(keepShownOrder(['a', 'gone', 'b'], items('b a a c'), id))).toBe('a b c');
  });

  it('keeps Shorts rows on screen unchanged when a late photo page lands', () => {
    const video = (n: number) => ({ id: `v${n}`, aspect: n % 3 === 0 ? 16 / 9 : 9 / 16 });
    const photo = (n: number) => ({ id: `p${n}`, aspect: 9 / 16 });
    const videos = Array.from({ length: 40 }, (_, n) => video(n));
    const pack = (list: { id: string; aspect: number }[]) =>
      packBricks(list, (item) => brickShape(item.aspect), (item) => item.id, false).map((row) => row.key);
    const before = interleaveShorts(videos, Array.from({ length: 5 }, (_, n) => photo(n)));
    const after = interleaveShorts(videos, Array.from({ length: 20 }, (_, n) => photo(n)));
    const rowsBefore = pack(before);
    // Mixed as it comes, the rows already on screen change.
    expect(pack(after).slice(0, rowsBefore.length)).not.toEqual(rowsBefore);
    const held = keepShownOrder(before.map(id), after, (item) => item.id);
    expect(pack(held).slice(0, rowsBefore.length)).toEqual(rowsBefore);
    expect(held).toHaveLength(after.length);
  });
});
