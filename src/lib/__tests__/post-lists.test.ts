import { describe, expect, it } from 'vitest';
import { draftListAudience, listReach, peopleOnLists, toggleList } from '../post-lists';
import { shownVisibility } from '../post-visibility';

const groups = [
  { id: 'a', name: 'Best friends', members: ['0x1', '0x2', '0xme'] },
  { id: 'b', name: 'Trance crew', members: ['0x2', '0x3'] },
];

describe('posting to saved lists', () => {
  it('refuses damaged exclusions and restores the address casing used by the picker', () => {
    const restore = (address: string, name: unknown) => draftListAudience(JSON.parse(JSON.stringify({
      visibility: 'lists', listAudience: { lists: ['a'], except: [{ address, name }] },
    })));
    expect(listReach(restore(' 0x2 ', 'Ann'), groups, '0xme')).toEqual([]);
    expect(listReach(restore('0x2', {}), groups, '0xme')).toEqual([]);
    expect(restore('0X2', 'Ann').except[0].address).toBe('0x2');
  });
  it('counts someone on two lists once and never yourself', () => {
    expect(peopleOnLists(['a', 'b'], groups, '0xME')).toEqual(['0x1', '0x2', '0x3']);
  });
  it('leaves out who was left out, and forgets a list that is gone', () => {
    expect(listReach({ lists: ['a', 'gone'], except: [{ address: '0X2', name: 'Moggel' }] }, groups, '0xme')).toEqual(['0x1']);
  });
  it('picks and unpicks a list', () => {
    expect(toggleList(toggleList({ lists: ['a'], except: [] }, 'b'), 'a').lists).toEqual(['b']);
  });
  it('tells a post for lists or for yourself apart from one for mentioned people', () => {
    expect(shownVisibility({ visibility: 'direct', toLists: true })).toBe('lists');
    expect(shownVisibility({ visibility: 'direct', justMe: true })).toBe('self');
    expect(shownVisibility({ visibility: 'direct' })).toBe('direct');
    expect(shownVisibility({})).toBeUndefined();
  });
});
