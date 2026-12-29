import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadFailed } from './LoadFailed';

describe('LoadFailed', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('asks again on a tap', () => {
    const retry = vi.fn();
    render(<LoadFailed onRetry={retry} />);
    act(() => screen.getByRole('button').click());
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('asks again by itself once the connection is back', () => {
    const retry = vi.fn();
    render(<LoadFailed onRetry={retry} />);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(retry).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(500); });
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when the list came back first', () => {
    const retry = vi.fn();
    const { unmount } = render(<LoadFailed onRetry={retry} />);
    act(() => { window.dispatchEvent(new Event('online')); });
    unmount();
    vi.advanceTimersByTime(500);
    expect(retry).not.toHaveBeenCalled();
  });
});
