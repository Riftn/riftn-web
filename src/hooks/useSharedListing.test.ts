import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useSharedListing } from './useSharedListing';

it('opens only the exact listing and leaves it closed on refresh', () => {
  const reset = vi.fn();
  const select = vi.fn();
  const { rerender } = renderHook(({ handle, search }) =>
    useSharedListing(handle, search, [{ username: 'usdc2' }, { username: 'usdc' }], select, reset),
    { initialProps: { handle: '@USDC', search: 'previous' } });
  expect(reset).toHaveBeenCalledWith('usdc');
  expect(select).toHaveBeenLastCalledWith(null);
  rerender({ handle: '@USDC', search: 'usdc' });
  expect(select).toHaveBeenLastCalledWith({ username: 'usdc' });
  select.mockClear();
  rerender({ handle: '@USDC', search: 'usdc' });
  expect(select).not.toHaveBeenCalled();
  rerender({ handle: 'usd', search: 'usd' });
  expect(select).toHaveBeenLastCalledWith(null);
});
