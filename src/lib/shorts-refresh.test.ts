import { expect, it } from 'vitest';
import { keepShownOrder, shuffledShortIds } from './shown-order';

it('changes the lead on repeated refreshes without losing or repeating shorts', () => {
  const ids = ['a', 'b', 'a', 'c'];
  const first = shuffledShortIds(ids, 'a');
  const second = shuffledShortIds(ids, first[0]);
  expect(first[0]).not.toBe('a');
  expect(second[0]).not.toBe(first[0]);
  expect([...second].sort()).toEqual(['a', 'b', 'c']);
  expect(ids).toEqual(['a', 'b', 'a', 'c']);
  expect(shuffledShortIds([])).toEqual([]);
  expect(shuffledShortIds(['a'], 'a')).toEqual(['a']);
});

it('keeps the refreshed prefix, uses fresh records and appends overlap only once', () => {
  const order = ['b', 'gone', 'a'];
  const items = ['a', 'c', 'b', 'a', 'd'].map(id => ({ id }));
  const shown = keepShownOrder(order, items, item => item.id);
  expect(shown.map(item => item.id)).toEqual(['b', 'a', 'c', 'd']);
  expect(shown[1]).toBe(items[0]);
});
