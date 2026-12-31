import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const say = vi.hoisted(() => vi.fn(async () => ({ counted: 0 })));
vi.mock('@/lib/api/dehub/arcade-boards', () => ({ TIMED_GAMES: ['barca'], stillPlaying: say }));
import { useArcadeTime } from '@/hooks/use-arcade-time';

const focus = vi.spyOn(document, 'hasFocus');
beforeEach(() => { vi.useFakeTimers(); say.mockClear(); focus.mockReturnValue(true); });
afterEach(() => vi.useRealTimers());

it('reports twice a minute while the game is in front, and once on leaving', () => {
  const { unmount } = renderHook(() => useArcadeTime('barca', true));
  vi.advanceTimersByTime(60_000);
  expect(say).toHaveBeenCalledTimes(3);
  focus.mockReturnValue(false);
  vi.advanceTimersByTime(60_000);
  expect(say).toHaveBeenCalledTimes(3);
  focus.mockReturnValue(true);
  unmount();
  expect(say).toHaveBeenCalledTimes(4);
});

it('says nothing signed out, or for a game with its own score', () => {
  renderHook(() => useArcadeTime('barca', false));
  renderHook(() => useArcadeTime('street-slayer', true));
  vi.advanceTimersByTime(60_000);
  expect(say).not.toHaveBeenCalled();
});
