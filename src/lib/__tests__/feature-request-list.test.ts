import { expect, it, vi } from 'vitest';
import { requestListErrors } from '../feature-request-list';

it('offers a page retry without replacing loaded requests', () => {
  const fetchNextPage = vi.fn();
  const view = requestListErrors({ isError: true, isFetchNextPageError: true, fetchNextPage });
  expect(view.showListError).toBe(false);
  expect(fetchNextPage).not.toHaveBeenCalled();
  view.retryNextPage?.();
  expect(fetchNextPage).toHaveBeenCalledExactlyOnceWith();
});

it('keeps the initial error and successful list free of page retries', () => {
  for (const isError of [true, false]) {
    expect(requestListErrors({ isError, isFetchNextPageError: false, fetchNextPage: vi.fn() }))
      .toEqual({ showListError: isError, retryNextPage: undefined });
  }
});
