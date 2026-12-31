import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { PokerHandView } from '@/lib/api/dehub/poker';
import { useAutoMove } from './use-auto-move';

const hand = (more: object) => ({ number: 1, street: 'flop', pot: 300, options: null, ...more }) as unknown as PokerHandView;
const start = () => {
  const play = vi.fn();
  return { play, ...renderHook(({ now }) => useAutoMove(now, false, play), { initialProps: { now: hand({}) } }) };
};

it('answers once when the turn comes, and checks when that is free', () => {
  const { play, result, rerender } = start();
  act(() => result.current.pick('fold'));
  expect(play).not.toHaveBeenCalled();
  rerender({ now: hand({ options: { canCheck: true } }) });
  rerender({ now: hand({ options: { canCheck: true } }) });
  expect(play.mock.calls).toEqual([[{ type: 'check' }]]);
  rerender({ now: hand({ pot: 500, options: { canCheck: false } }) });
  expect(play).toHaveBeenLastCalledWith({ type: 'fold' });
});

it('does nothing in the next hand, or once it is tapped off', () => {
  const { play, result, rerender } = start();
  act(() => result.current.pick('call'));
  act(() => result.current.pick('call'));
  rerender({ now: hand({ options: { canCheck: false } }) });
  act(() => result.current.pick('call'));
  play.mockClear();
  rerender({ now: hand({ number: 2, options: { canCheck: false } }) });
  expect(play).not.toHaveBeenCalled();
});
