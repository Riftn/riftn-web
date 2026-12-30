import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useShortsPagination } from '../use-shorts-pagination';

afterEach(cleanup);

it('resumes after a swipe past four filtered pages without spending reads on rerenders', () => {
  const read = vi.fn();
  const props = { index: 0, length: 4, loading: false, more: true };
  const { rerender, result } = renderHook(
    p => useShortsPagination(p.index, p.length, p.more, p.loading, () => read()),
    { initialProps: props },
  );
  for (let page = 1; page <= 4; page++) {
    rerender(props);
    expect(read).toHaveBeenCalledTimes(page);
    rerender({ ...props, loading: true });
    rerender(props);
  }
  expect(read).toHaveBeenCalledTimes(4);
  expect(result.current).toBeUndefined();
  rerender({ ...props, index: 1 });
  expect(read).toHaveBeenCalledTimes(5);
  rerender({ ...props, index: 1, length: 12 });
  expect(read).toHaveBeenCalledTimes(5);
});

it('offers another read at the last slide only while more pages exist', () => {
  const read = vi.fn();
  const { rerender, result } = renderHook(
    ({ more, loading }) => useShortsPagination(0, 1, more, loading, read),
    { initialProps: { more: true, loading: false } },
  );
  for (let page = 1; page <= 4; page++) {
    rerender({ more: true, loading: true });
    expect(result.current).toBeUndefined();
    rerender({ more: true, loading: false });
  }
  expect(read).toHaveBeenCalledTimes(4);
  result.current?.();
  expect(read).toHaveBeenCalledTimes(5);
  rerender({ more: false, loading: false });
  expect(result.current).toBeUndefined();
  expect(read).toHaveBeenCalledTimes(5);
});
