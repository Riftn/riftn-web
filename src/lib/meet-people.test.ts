import { beforeEach, expect, it } from 'vitest';
import { canShowOnCard, mixPeople, readSkips, saveSkips, swipeChoice } from './meet-people';

const person = (address: string, extra = {}) => ({ address, displayName: address, badgeBalance: 0, ...extra }) as never;

beforeEach(() => localStorage.clear());

it('takes turns and shows somebody on both lists once, as new', () => {
  const mixed = mixPeople(
    [{ user: person('0xA'), joinedAt: '2026-12-30' }, { user: person('0xB'), joinedAt: '2026-12-29' }],
    [person('0xC'), person('0xa', { aboutMe: 'hi' }), person('0xD')],
  );
  expect(mixed.map((p) => p.user.address.toLowerCase())).toEqual(['0xa', '0xc', '0xb', '0xd']);
  expect(mixed[0]).toMatchObject({ joinedAt: '2026-12-30', user: { aboutMe: 'hi' } });
});

it('keeps a newcomer new when the suggestion comes up first', () => {
  const mixed = mixPeople([{ user: person('0xA') }, { user: person('0xB'), joinedAt: 'x' }], [person('0xB')]);
  expect(mixed[1]).toMatchObject({ joinedAt: 'x', user: { address: '0xB' } });
});

it('forgets a skip after a month', () => {
  const now = Date.now();
  saveSkips({ '0xa': now - 31 * 86_400_000, '0xb': now });
  expect(Object.keys(readSkips(now))).toEqual(['0xb']);
});

it('follows right, skips left, and lets a small move go back', () => {
  expect(swipeChoice(140, 0)).toBe('follow');
  expect(swipeChoice(-40, -900)).toBe('skip');
  expect(swipeChoice(60, 100)).toBeNull();
});

describe('pictures on a card', () => {
  it('come from open posts only', () => {
    expect(canShowOnCard({ tokenId: 1, streamInfo: '{"addBountyFirstXViewers":0}', plansDetails: [] })).toBe(true);
    expect(canShowOnCard({ tokenId: 1, contentRating: 'mature' })).toBe(false);
    expect(canShowOnCard({ tokenId: 1, contentRating: 'pending' })).toBe(false);
    expect(canShowOnCard({ tokenId: 1, matureContent: true })).toBe(false);
    expect(canShowOnCard({ tokenId: 1, streamInfo: '{"isLockContent":true}' })).toBe(false);
    expect(canShowOnCard({ tokenId: 1, streamInfo: { isPayPerView: true } })).toBe(false);
    expect(canShowOnCard({ tokenId: 1, plansDetails: [{ id: 1 }] })).toBe(false);
    expect(canShowOnCard({ tokenId: 1, spoilerText: 'Ending' })).toBe(false);
  });
});
