import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useListLooks, writeListLooks } from './follow-group-looks';

it('retains the edited look when storage is full until another tab replaces it', () => {
  writeListLooks({});
  const hook = renderHook(useListLooks);
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  try {
    act(() => writeListLooks({ one: { color: 'red' } }));
    expect(hook.result.current.one?.color).toBe('red');
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'other' })); });
    expect(hook.result.current.one?.color).toBe('red');
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'follow-group-looks' })); });
    expect(hook.result.current).toEqual({});
  } finally {
    write.mockRestore();
    hook.unmount();
  }
});
