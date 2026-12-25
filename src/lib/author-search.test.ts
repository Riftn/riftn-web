import { expect, it } from 'vitest';
import { byAuthor, parseAuthorSearch } from './author-search';

it('keeps the whole keyword phrase and normalizes the leading handle', () => {
  expect(parseAuthorSearch('  @DJ_7   summer mix  ')).toEqual({ author: 'dj_7', keywords: 'summer mix' });
  expect(parseAuthorSearch('@d x')).toEqual({ author: 'd', keywords: 'x' });
});

it.each(['@dj ', 'summer @dj', 'dj@example.org mix', '@@dj mix', '@dj! mix', 'summer mix'])(
  'leaves ordinary searches unchanged for %s', query => {
    expect(parseAuthorSearch(query)).toBeNull();
  },
);

it('only keeps exact author matches from the visible page, without changing access flags', () => {
  const flat = { minterUsername: 'DJ', isUnlocked: false };
  const nested = { minterUser: { username: '@Dj' } };
  const others = [
    { minterUsername: 'dj2' },
    { minterUser: { username: null }, displayName: 'dj', description: '@dj' },
  ];
  expect(byAuthor([...others, flat, nested], 'dj')).toEqual([flat, nested]);
  expect(byAuthor(others, 'dj')).toEqual([]);
});

it('can find an author on a later page without matching a different minter', () => {
  const first = { minterUsername: 'other', creator: { username: 'dj' } };
  const next = { creator: { username: 'dj' } };
  expect(byAuthor([first], 'dj')).toEqual([]);
  expect(byAuthor([first, next], 'dj')).toEqual([next]);
});
