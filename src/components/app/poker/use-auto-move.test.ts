import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { PokerHandView } from '@/lib/api/dehub/poker';
import { type AutoMove, useAutoMove } from './use-auto-move';

const hand = (more: object) => ({ number: 1, street: 'flop', pot: 300, options: null, ...more }) as unknown as PokerHandView;
const myTurn = (canCheck: boolean, more = {}) => hand({ options: { canCheck }, ...more });
const start = (move: AutoMove) => {
  const play = vi.fn();
  const hook = renderHook(({ now }) => useAutoMove(now, false, play), { initialProps: { now: hand({}) } });
  act(() => hook.result.current.pick(move));
  return { play, ...hook };
};

it.each([['fold', true, 'fold'], ['fold', false, 'fold'], ['checkFold', true, 'check'], ['checkFold', false, 'fold'], ['call', true, 'check'], ['call', false, 'call']] as const)('%s with a free check %s plays %s', (move, free, type) => {
  const { play, rerender } = start(move);
  expect(play).not.toHaveBeenCalled();
  rerender({ now: myTurn(free) });
  expect(play.mock.calls).toEqual([[{ type }]]);
});

it('plays one turn only', () => {
  const { play, rerender } = start('call');
  rerender({ now: myTurn(false) });
  rerender({ now: hand({ pot: 500 }) });
  rerender({ now: myTurn(false, { pot: 700 }) });
  expect(play).toHaveBeenCalledTimes(1);
});

it('does nothing in the next hand, or once it is tapped off', () => {
  const { play, result, rerender } = start('call');
  rerender({ now: myTurn(false, { number: 2 }) });
  rerender({ now: hand({ number: 3 }) });
  act(() => result.current.pick('fold'));
  act(() => result.current.pick('fold'));
  rerender({ now: myTurn(false, { number: 3 }) });
  expect(play).not.toHaveBeenCalled();
});
