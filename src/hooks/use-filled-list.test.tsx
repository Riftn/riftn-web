import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useFilledList } from './use-filled-list';

const rows = Array.from({ length: 30 }, (_, i) => i);
let idle: (() => void)[] = [];
const rest = () => act(() => { const now = idle; idle = []; now.forEach((run) => run()); });

beforeEach(() => {
  idle = [];
  vi.stubGlobal('requestIdleCallback', (run: () => void) => idle.push(run));
  vi.stubGlobal('cancelIdleCallback', () => { idle = []; });
});
afterEach(() => vi.unstubAllGlobals());

it('draws the first rows with the page and the rest a few at a time', () => {
  const { result } = renderHook(() => useFilledList(rows, 6));
  expect(result.current).toEqual(rows.slice(0, 6));
  rest();
  expect(result.current).toHaveLength(14);
  for (let i = 0; i < 5; i++) rest();
  expect(result.current).toEqual(rows);
  expect(idle).toHaveLength(0);
});

it('a short list is there at once', () => {
  const { result } = renderHook(() => useFilledList(rows.slice(0, 4), 6));
  expect(result.current).toHaveLength(4);
  expect(idle).toHaveLength(0);
});
