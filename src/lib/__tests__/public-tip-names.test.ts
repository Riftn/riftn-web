import { expect, it } from 'vitest';
import { publicTipNames } from '../public-tip-names';

type Row = Parameters<typeof publicTipNames>[0][number];
const message = (extra: object = {}) => ({
  content: 'Thanks', tip: { amount: 12.5 }, writor: { username: 'ash', displayName: 'Ash' }, ...extra,
} as Row);
const names = (rows: Row[]) => publicTipNames(rows);

it('uses only published top-level tip bylines and lists a name once', () => {
  expect(names([
    message(), message(), message({ writor: { username: 'river' } }),
    message({ content: '  ' }), message({ parentId: 5 }), message({ tip: null }),
  ])).toEqual(['Ash', 'river']);
});

it('does not recover a sender from hidden, anonymous or missing bylines', () => {
  for (const extra of [
    { user: { username: '@Anonymous', displayName: 'Ash' } },
    { anonymous: true }, { isAnonymous: true }, { meta: { anonymous: true } },
    { tip: { amount: 2, isAnonymous: true } }, { isPrivate: true }, { hiddenByCreator: true },
    { notFound: true }, { user: { isBlocked: true, username: 'ash' } },
    { writor: { displayName: 'Ash', username: 'Anonymous' } },
    { writor: { username: '0x123456789abcdef' } },
    { writor: undefined, address: '0x123456789abcdef' },
    { content: '' }, { parentId: 5 }, { tip: { amount: 0 } }, { tip: null },
  ]) expect(names([message(extra)])).toEqual([]);
});
