import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BUFFER_RING_QUIET_MS, LiveBufferRing } from '../LiveBufferRing';

const ring = (root: HTMLElement) => root.querySelector('[data-live-buffer-ring]');

describe('LiveBufferRing', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('draws nothing while the picture plays', () => {
    const { container } = render(<LiveBufferRing show={false} />);
    expect(ring(container)).toBeNull();
  });

  it('sits on video and is hidden from screen readers', () => {
    const { container } = render(<LiveBufferRing show />);
    expect(ring(container)?.getAttribute('data-phase')).toBe('in');
    expect(ring(container)?.hasAttribute('data-on-media')).toBe(true);
    expect(ring(container)?.getAttribute('aria-hidden')).toBe('true');
  });

  it('goes without a fade when the stall ended inside the quiet window', () => {
    const { container, rerender } = render(<LiveBufferRing show />);
    act(() => { vi.advanceTimersByTime(BUFFER_RING_QUIET_MS - 100); });
    rerender(<LiveBufferRing show={false} />);
    expect(ring(container)).toBeNull();
  });

  it('stays mounted while it leaves, then goes', () => {
    const { container, rerender } = render(<LiveBufferRing show />);
    act(() => { vi.advanceTimersByTime(BUFFER_RING_QUIET_MS + 500); });
    rerender(<LiveBufferRing show={false} />);
    expect(ring(container)?.getAttribute('data-phase')).toBe('out');
    act(() => { vi.advanceTimersByTime(250); });
    expect(ring(container)).toBeNull();
  });

  it('comes back in when a new stall starts while it is leaving', () => {
    const { container, rerender } = render(<LiveBufferRing show />);
    act(() => { vi.advanceTimersByTime(1000); });
    rerender(<LiveBufferRing show={false} />);
    rerender(<LiveBufferRing show />);
    act(() => { vi.advanceTimersByTime(400); });
    expect(ring(container)?.getAttribute('data-phase')).toBe('in');
  });
});
