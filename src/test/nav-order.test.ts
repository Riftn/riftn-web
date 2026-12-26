import { describe, expect, it } from 'vitest';
import { applyMenuOrder, applyNavOrder, mergeMenuOrder, mergeNavOrder, sanitiseNavOrder } from '@/lib/nav-order';
import { NAV_ITEMS } from '@/constants/app.constants';
import { navItemId } from '@/components/app/navigation/nav-item-id';

const id = (s: string) => s;

describe('nav order', () => {
  it('keeps the default order when nothing is saved', () => {
    expect(applyNavOrder(['a', 'b', 'c'], [], id)).toEqual(['a', 'b', 'c']);
  });

  it('applies a saved order and slots new items after their default neighbour', () => {
    expect(applyNavOrder(['a', 'b', 'new', 'c'], ['c', 'a', 'b'], id)).toEqual(['c', 'a', 'b', 'new']);
    expect(applyNavOrder(['first', 'a', 'b'], ['b', 'a'], id)).toEqual(['first', 'b', 'a']);
  });

  it('ignores saved ids that no longer exist', () => {
    expect(applyNavOrder(['a', 'b'], ['gone', 'b', 'a'], id)).toEqual(['b', 'a']);
  });

  it('keeps hidden ids in place when saving a filtered drag', () => {
    // "x" was hidden (kids mode / other platform) between a and b.
    expect(mergeNavOrder(['a', 'x', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'a', 'x', 'b']);
    expect(mergeNavOrder(['x', 'a', 'b'], ['b', 'a'])).toEqual(['x', 'b', 'a']);
  });

  it('sanitises junk from the account blob', () => {
    expect(sanitiseNavOrder(['a', 'a', 3, '', null, 'b'])).toEqual(['a', 'b']);
    expect(sanitiseNavOrder('nope')).toEqual([]);
  });

  it.each([
    ['My Files', 'myFiles.title', 'Books'],
    ['Friends', 'network.friends', 'Events'],
    ['Music', 'nav.music', 'Books'],
  ])('keeps %s in the same position in the desktop grid and iOS drawer', (label, drawerId, neighbour) => {
    const item = NAV_ITEMS.find((row) => row.label === label)!;
    const other = NAV_ITEMS.find((row) => row.label === neighbour)!;
    const web = [navItemId(other), navItemId(item)];
    const drawer = [navItemId(other), drawerId];
    expect(applyMenuOrder([item, other], drawer, navItemId)).toEqual([other, item]);
    expect(applyMenuOrder([item, other], web, navItemId)).toEqual([other, item]);
    expect(mergeMenuOrder([drawerId, 'hidden', ...web], web)).toEqual([...drawer, 'hidden']);
  });

  it('gives every menu destination its own id', () => {
    const ids = NAV_ITEMS.map(navItemId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

it('keeps the first Market pin across both spellings and preserves hidden neighbours', () => {
  const old = ['nav.market', 'hidden', 'nav.home', 'fractions.title'];
  expect(sanitiseNavOrder(old)).toEqual(['fractions.title', 'hidden', 'nav.home']);
  expect(applyNavOrder(['nav.home', 'nav.market'], ['fractions.title', 'nav.home'], x => x))
    .toEqual(['nav.market', 'nav.home']);
  expect(mergeNavOrder(old, ['nav.home', 'nav.market'])).toEqual(['nav.home', 'nftMarket.title', 'hidden']);
});

it('moves Activity and old Market pins to NFTs & Fractions without hiding it for a retired preference', () => {
  expect(sanitiseNavOrder(['nav.activity', 'nav.market'], true)).toEqual(['nftMarket.title']);
  expect(sanitiseNavOrder(['fractions.title', 'fractions.tabCollect'], true)).toEqual(['nftMarket.title']);
  expect(applyNavOrder(['nav.home', 'fractions.tabCollect'], ['fractions.title', 'nav.home'], x => x))
    .toEqual(['fractions.tabCollect', 'nav.home']);
  expect(sanitiseNavOrder(['nav.activity'], false)).toEqual(['nav.activity']);
  expect(sanitiseNavOrder(['nav.market'], false)).toEqual(['fractions.title']);
});
