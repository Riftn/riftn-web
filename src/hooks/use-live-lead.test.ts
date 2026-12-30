import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_LEAD_HOLD_MS, useLiveLead } from './use-live-lead';

const a = { id: 'a' };
const b = { id: 'b' };
type Props = { streams: { id: string }[]; ready: boolean; loading: boolean };
const run = (initialProps: Props) =>
  renderHook(({ streams, ready, loading }: Props) => useLiveLead(streams, ready, loading), { initialProps });

describe('useLiveLead', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('waits a moment for the live list, then shows both together', () => {
    const { result, rerender } = run({ streams: [], ready: true, loading: true });
    expect(result.current.holding).toBe(true);
    rerender({ streams: [a], ready: true, loading: false });
    expect(result.current).toEqual({ holding: false, live: [a] });
  });

  it('never adds a stream on top of a grid that already shows', () => {
    const { result, rerender } = run({ streams: [], ready: true, loading: true });
    act(() => { vi.advanceTimersByTime(LIVE_LEAD_HOLD_MS); });
    expect(result.current.holding).toBe(false);
    rerender({ streams: [a], ready: true, loading: false });
    expect(result.current.live).toEqual([]);
  });

  it('lets a stream that ended go, and takes new ones on a refresh', () => {
    const { result, rerender } = run({ streams: [a], ready: true, loading: false });
    rerender({ streams: [], ready: true, loading: false });
    expect(result.current.live).toEqual([]);
    rerender({ streams: [a, b], ready: false, loading: false });
    rerender({ streams: [a, b], ready: true, loading: false });
    expect(result.current.live).toEqual([a, b]);
  });
});
