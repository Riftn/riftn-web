import { act, render, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ChristmasLogo from './ChristmasLogo';
import { CROSS_PATH, WORDMARK_PATH } from './christmasArtwork';
import { useChristmasDay } from './useChristmasDay';

afterEach(() => { vi.useRealTimers(); });

it('changes an open header at both local midnights and after resume', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 24, 23, 59, 59));
  const { result, unmount } = renderHook(() => useChristmasDay());
  expect(result.current).toBe(false);
  act(() => { vi.advanceTimersByTime(1000); });
  expect(result.current).toBe(true);
  act(() => { vi.advanceTimersByTime(86_400_000); });
  expect(result.current).toBe(false);
  vi.setSystemTime(new Date(2027, 11, 25, 16));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(result.current).toBe(true);
  unmount();
});

it('keeps the original cross and drops only the letters in the compact logo', () => {
  const { container, rerender } = render(<ChristmasLogo wordmark width={135} height={40} />);
  const paths = () => Array.from(container.querySelectorAll('path'), p => p.getAttribute('d'));
  expect(paths()).toEqual([WORDMARK_PATH, CROSS_PATH]);
  rerender(<ChristmasLogo width={42} height={36} />);
  expect(paths()).toEqual([CROSS_PATH]);
  expect(container.querySelectorAll('stop')).toHaveLength(4);
});
