import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useSteadyObject } from '@/hooks/use-steady-object';

it('hands out the same object until a field changes', () => {
  const play = () => {};
  const { result, rerender } = renderHook((next: object) => useSteadyObject(next), { initialProps: { play, volume: 1 } as object });
  const first = result.current;
  rerender({ play, volume: 1 });
  expect(result.current).toBe(first);
  rerender({ play, volume: 0.5 });
  expect(result.current).toEqual({ play, volume: 0.5 });
  const second = result.current;
  rerender({ play });
  expect(result.current).not.toBe(second);
  rerender({ play, station: undefined });
  expect(Object.keys(result.current)).toEqual(['play', 'station']);
});
