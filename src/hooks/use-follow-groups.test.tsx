import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_GROUPS, useFollowGroups } from './use-follow-groups';
import { readGroups, writeGroups } from '@/lib/follow-groups';
import { readListLooks, sanitiseListLooks, writeListLooks } from '@/lib/follow-group-looks';

const ids = () => readGroups().map(g => g.id);

describe('managing lists', () => {
  beforeEach(() => {
    writeListLooks({ b: { color: 'red' } });
    writeGroups([
      { id: 'a', name: 'Family', members: ['0x1', '0x2'] },
      { id: 'b', name: 'Crew', members: ['0x2', '0x3'] },
      { id: 'c', name: 'Artists', members: ['0x4'] },
    ]);
  });

  it('merges lists with each person once and keeps the others', () => {
    const { result } = renderHook(() => useFollowGroups());
    act(() => { result.current.mergeGroups('a', ['b', 'c'], false); });
    expect(readGroups()[0].members).toEqual(['0x1', '0x2', '0x3', '0x4']);
    expect(ids()).toEqual(['a', 'b', 'c']);
  });

  it('takes the merged lists away when asked, and undo brings them back', () => {
    const { result } = renderHook(() => useFollowGroups());
    let undo = () => {};
    act(() => { undo = result.current.mergeGroups('a', ['b', 'a'], true); });
    expect(ids()).toEqual(['a', 'c']);
    expect(readListLooks()).toEqual({});
    act(() => undo());
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(readGroups()[0].members).toEqual(['0x1', '0x2']);
    expect(readListLooks()).toEqual({ b: { color: 'red' } });
  });

  it('duplicates a list with its look, under the first, until the lists are full', () => {
    const { result } = renderHook(() => useFollowGroups());
    act(() => { result.current.duplicateGroup('b', 'Crew copy'); });
    const copy = readGroups()[2];
    expect(copy).toMatchObject({ name: 'Crew copy', members: ['0x2', '0x3'] });
    expect(readListLooks()[copy.id]).toEqual({ color: 'red' });
    act(() => writeGroups(Array.from({ length: MAX_GROUPS }, (_, i) => ({ id: `g${i}`, name: `L${i}`, members: [] }))));
    act(() => { expect(result.current.duplicateGroup('g1', 'x')).toBeNull(); });
    expect(readGroups()).toHaveLength(MAX_GROUPS);
  });

  it('drops the look with the list, and only keeps looks it knows', () => {
    const { result } = renderHook(() => useFollowGroups());
    act(() => { result.current.deleteGroup('b'); });
    expect(readListLooks()).toEqual({});
    act(() => { result.current.setLook('a', { icon: 'star', color: 'blue' }); });
    act(() => { result.current.setLook('a', { color: undefined }); });
    expect(readListLooks()).toEqual({ a: { icon: 'star' } });
    expect(sanitiseListLooks({ a: { color: 'toString', icon: 'nope', cover: 'javascript:alert(1)' }, b: { cover: 'https://x.y/z.jpg' } })).toEqual({ b: { cover: 'https://x.y/z.jpg' } });
  });
});
