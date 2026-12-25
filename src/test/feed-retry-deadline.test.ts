import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useAutoRetryFeed } from '@/hooks/use-auto-retry-feed';

afterEach(() => { vi.useRealTimers(); });

it('bounds empty feed retries even when renders replace the refetch callback', () => {
  vi.useFakeTimers();
  const first = vi.fn();
  const next = vi.fn();
  const { result, rerender, unmount } = renderHook((refetch) => useAutoRetryFeed({
    itemCount: 0, isError: false, isLoading: false, refetch, maxRetries: 2,
  }), { initialProps: first });
  act(() => { vi.advanceTimersByTime(1500); });
  rerender(next);
  act(() => { vi.advanceTimersByTime(500); });
  expect(first).not.toHaveBeenCalled();
  expect(next).toHaveBeenCalledTimes(1);
  act(() => { vi.advanceTimersByTime(2000); });
  expect(next).toHaveBeenCalledTimes(2);
  expect(result.current.isAutoRetrying).toBe(false);
  expect(result.current.retriesExhausted).toBe(true);
  unmount();
});
