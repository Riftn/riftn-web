import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { sanitiseGroups, useFollowGroupList, writeGroups } from './follow-groups';

const group = { id: 'one', name: 'Friends', members: ['alice'] };

it('keeps the first valid group per ID, including its original audience', () => {
  expect(sanitiseGroups([{ ...group, name: ' ' }, group, { ...group, members: ['bob'] }])).toEqual([group]);
});

it('keeps a failed save in memory until a relevant external change', () => {
  writeGroups([]);
  const hook = renderHook(useFollowGroupList);
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  try {
    act(() => writeGroups([group]));
    expect(hook.result.current).toEqual([group]);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'other' })); });
    expect(hook.result.current).toEqual([group]);
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'follow-groups' })); });
    expect(hook.result.current).toEqual([]);
  } finally {
    write.mockRestore();
    hook.unmount();
  }
});
