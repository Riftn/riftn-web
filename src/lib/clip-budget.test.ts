import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClipBudget, nextLimit, useClipBudget } from './clip-budget';

describe('createClipBudget', () => {
  it('hands places out in order and takes the newest back first', () => {
    const budget = createClipBudget();
    const told: string[] = [];
    const slot = (name: string) => (yes: boolean) => { told.push(`${name}:${yes}`); };
    budget.want(slot('a'));
    const leaveB = budget.want(slot('b'));
    budget.want(slot('c'));
    expect(told).toEqual([]);
    budget.setLimit(2);
    expect(told).toEqual(['a:true', 'b:true']);
    leaveB();
    expect(told.at(-1)).toBe('c:true');
    budget.setLimit(1);
    expect(told.at(-1)).toBe('c:false');
  });
});

describe('nextLimit', () => {
  it('lets clips in while frames keep coming, up to what the machine managed', () => {
    expect(nextLimit(0, 60, 12, true)).toEqual({ limit: 3, cap: 12 });
    expect(nextLimit(3, 60, 3, true)).toEqual({ limit: 3, cap: 3 });
    // Clips still on their way in have not cost anything yet.
    expect(nextLimit(3, 60, 12, false)).toEqual({ limit: 3, cap: 12 });
  });

  it('takes the last ones back when they stop, and remembers', () => {
    expect(nextLimit(6, 20, 12, true)).toEqual({ limit: 3, cap: 3 });
    expect(nextLimit(6, 5, 12, true)).toEqual({ limit: 0, cap: 0 });
    expect(nextLimit(3, 34, 12, true)).toEqual({ limit: 3, cap: 12 });
  });
});

describe('useClipBudget', () => {
  let frame: FrameRequestCallback | null = null;
  let now = 0;
  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { frame = cb; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => { frame = null; });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  const run = (ms: number, gap: number) => act(() => {
    for (const end = now + ms; now < end;) { now += gap; const cb = frame; frame = null; cb?.(now); }
  });

  it('fills the wall on a quick machine and empties it on a slow one', () => {
    const budget = createClipBudget();
    const setLimit = vi.spyOn(budget, 'setLimit');
    vi.spyOn(budget, 'full').mockReturnValue(true);
    const { result } = renderHook(() => useClipBudget(budget, true));
    act(() => { vi.advanceTimersByTime(500); });
    run(1200, 16);
    expect(setLimit).toHaveBeenLastCalledWith(12);
    run(4000, 200);
    expect(setLimit).toHaveBeenLastCalledWith(0);
    // Even the drifting stills are too much for a machine this slow.
    expect(result.current).toBe(true);
  });

  it('gives a wall stopped by the opening one more go, not two', () => {
    const budget = createClipBudget();
    const { result } = renderHook(() => useClipBudget(budget, true));
    act(() => { vi.advanceTimersByTime(500); });
    run(1000, 100);
    expect(result.current).toBe(true);
    run(1500, 16);
    expect(result.current).toBe(false);
    run(2400, 100);
    expect(result.current).toBe(true);
    run(1500, 16);
    expect(result.current).toBe(true);
  });
});
