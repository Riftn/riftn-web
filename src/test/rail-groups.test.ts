import { describe, expect, it } from 'vitest';
import type { NavItem } from '@/types/app.types';
import { draggedSection, railSectionOf, settleArcade, sortBySection, withTop, type RailSection } from '@/components/app/navigation/rail-groups';

const item = (label: string, path = `/app/${label}`) => ({ label, path }) as NavItem;
const sections: Record<string, RailSection> = { home: 'top', msg: 'top', wallet: 'main', books: 'create', tv: 'create' };
const of = (id: string) => sections[id];
const before = ['home', 'msg', 'wallet', 'books', 'tv'];

describe('the desktop menu groups', () => {
  it('keeps the everyday pages on top and follows moves made on the phone', () => {
    expect(railSectionOf(item('Messages'), 'm', {}, [])).toBe('top');
    expect(railSectionOf(item('Messages'), 'm', { m: 'create' }, ['!m'])).toBe('create');
    expect(railSectionOf(item('Arcade'), 'a', {}, [])).toBe('main');
    expect(railSectionOf(item('Arcade'), 'a', { a: 'discover' }, [])).toBe('discover');
    expect(railSectionOf(item('Arcade'), 'a', { a: 'main' }, ['a'])).toBe('top');
    expect(railSectionOf(item('Brand new page'), 'n', {}, [])).toBe('riftn');
  });

  it('puts Arcade above Communities in an order saved while it was in Discover, and leaves a chosen place alone', () => {
    const groups: Record<string, RailSection> = { home: 'top', wallet: 'main', communities: 'main', arcade: 'main', books: 'create', tv: 'discover', music: 'discover' };
    const settle = (rows: string[], arcade: RailSection = 'main') =>
      settleArcade(rows, (r) => r === 'arcade', (r) => r === 'communities', (r) => (r === 'arcade' ? arcade : groups[r]));
    expect(settle(['home', 'wallet', 'communities', 'books', 'tv', 'arcade', 'music'])).toEqual(['home', 'wallet', 'arcade', 'communities', 'books', 'tv', 'music']);
    const chosen = ['home', 'communities', 'wallet', 'arcade', 'books', 'tv', 'music'];
    expect(settle(chosen)).toEqual(chosen);
    const movedBack = ['home', 'wallet', 'communities', 'tv', 'arcade', 'music'];
    expect(settle(movedBack, 'discover')).toEqual(movedBack);
  });

  it('puts an old mixed order into groups without shuffling a group', () => {
    expect(sortBySection(['tv', 'home', 'wallet', 'books', 'msg'], of, ['top', 'main', 'create'])).toEqual(['home', 'msg', 'wallet', 'tv', 'books']);
  });

  it('moves a dragged row into the group of the row it passed, both ways', () => {
    expect(draggedSection('wallet', before, ['home', 'msg', 'books', 'wallet', 'tv'], of)).toBe('create');
    expect(draggedSection('books', before, ['home', 'msg', 'books', 'wallet', 'tv'], of)).toBe('main');
    expect(draggedSection('tv', before, ['home', 'msg', 'wallet', 'tv', 'books'], of)).toBe('create');
    expect(draggedSection('tv', before, before, of)).toBe('create');
  });

  it('remembers only what differs from the default top', () => {
    expect(withTop([], item('Arcade'), 'a', true)).toEqual(['a']);
    expect(withTop(['a'], item('Arcade'), 'a', false)).toEqual([]);
    expect(withTop([], item('Messages'), 'm', false)).toEqual(['!m']);
    expect(withTop(['!m'], item('Messages'), 'm', true)).toEqual([]);
  });
});
