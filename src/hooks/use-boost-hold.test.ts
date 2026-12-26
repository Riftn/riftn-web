import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOST_HOLD_MS, SAVED_BOOST_HOLD_MS, useBoostHold, useLateBoost, useSteadyBoost } from './use-boost-hold';

const start = (ready: boolean, waiting: boolean) =>
  renderHook(({ ready, waiting }) => useBoostHold(ready, waiting), { initialProps: { ready, waiting } });

describe('useBoostHold', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('holds the first posts until the boosted one is here', () => {
    const { result, rerender } = start(true, true);
    expect(result.current).toBe(true);
    rerender({ ready: true, waiting: false });
    expect(result.current).toBe(false);
  });

  it('gives up after the limit', () => {
    const { result, rerender } = start(false, true);
    rerender({ ready: true, waiting: true });
    act(() => { vi.advanceTimersByTime(BOOST_HOLD_MS - 1); });
    expect(result.current).toBe(true);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current).toBe(false);
  });

  it('waits less when the posts of the last visit are already here', () => {
    const { result } = start(true, true);
    act(() => { vi.advanceTimersByTime(SAVED_BOOST_HOLD_MS); });
    expect(result.current).toBe(false);
  });

  it('never hides posts that are already on screen', () => {
    const { result, rerender } = start(true, false);
    rerender({ ready: true, waiting: true });
    expect(result.current).toBe(false);
  });
});

describe('useSteadyBoost', () => {
  const a = { tokenId: 1 };
  const b = { tokenId: 2 };
  type Props = { boosts: { tokenId: number }[]; enabled?: boolean; round?: number };
  const open = (boosts: Props['boosts'], shown = false) => {
    const ref = { current: shown };
    const hook = renderHook(({ boosts, enabled = true, round = 0 }: Props) => useSteadyBoost(boosts, enabled, round, ref), { initialProps: { boosts } as Props });
    return { ...hook, ref };
  };
  const see = (state: DocumentVisibilityState) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
  };
  afterEach(() => { vi.restoreAllMocks(); });

  it('takes the first boost while the feed is still loading', () => {
    const { result, rerender } = open([]);
    rerender({ boosts: [a, b] });
    expect(result.current).toBe(a);
  });

  it('never moves the top once posts are on screen', () => {
    const { result, rerender, ref } = open([a]);
    ref.current = true;
    rerender({ boosts: [b, a] });
    expect(result.current).toBe(a);
    rerender({ boosts: [] });
    expect(result.current).toBe(a);
  });

  it('leaves an empty top empty until a refresh', () => {
    const { result, rerender, ref } = open([]);
    ref.current = true;
    rerender({ boosts: [a] });
    expect(result.current).toBeUndefined();
    rerender({ boosts: [a], round: 1 });
    expect(result.current).toBe(a);
  });

  it('catches up while the page is out of sight', () => {
    const { result, rerender, ref } = open([a]);
    ref.current = true;
    rerender({ boosts: [b] });
    act(() => { see('hidden'); });
    expect(result.current).toBe(b);
  });

  it('starts over after a filter was on', () => {
    const { result, rerender, ref } = open([a]);
    ref.current = true;
    rerender({ boosts: [], enabled: false });
    expect(result.current).toBeUndefined();
    rerender({ boosts: [b] });
    expect(result.current).toBe(b);
  });
});

describe('useLateBoost', () => {
  const open = (drawable: boolean, shown = false) => {
    const ref = { current: shown };
    const hook = renderHook(({ id = '1', drawable, round = 0 }: { id?: string; drawable: boolean; round?: number }) => useLateBoost(id, drawable, round, ref), { initialProps: { drawable } as { id?: string; drawable: boolean; round?: number } });
    return { ...hook, ref };
  };
  afterEach(() => { vi.restoreAllMocks(); });

  it('goes on top when its card is there before the posts', () => {
    const { result, rerender, ref } = open(false);
    rerender({ drawable: true });
    ref.current = true;
    rerender({ drawable: true });
    expect(result.current).toBe(false);
  });

  it('stays off the top when its card comes after the posts', () => {
    const { result, rerender, ref } = open(false);
    ref.current = true;
    rerender({ drawable: false });
    rerender({ drawable: true });
    expect(result.current).toBe(true);
  });

  it('gets the top on the next refresh', () => {
    const { result, rerender } = open(false, true);
    rerender({ drawable: true });
    expect(result.current).toBe(true);
    rerender({ drawable: true, round: 1 });
    expect(result.current).toBe(false);
  });

  it('gets the top while the page is out of sight', () => {
    const { result, rerender } = open(false, true);
    rerender({ drawable: true });
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current).toBe(false);
  });
});
