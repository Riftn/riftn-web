import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let touch: (() => void) | undefined;
let resting = true;
const waiting: Array<() => void> = [];
const lite = vi.hoisted(() => ({ on: false }));
vi.mock('@/hooks/use-boot-settled', () => ({ onFirstInteraction: (run: () => void) => { touch = run; return () => { touch = undefined; }; } }));
vi.mock('@/hooks/use-connection-quality', () => ({ getLiteMode: () => lite.on }));
vi.mock('@/lib/feed-scroll-activity', () => ({ afterFeedRests: (work: () => void) => {
  if (resting) { work(); return () => {}; }
  waiting.push(work);
  return () => { waiting.length = 0; };
} }));
const { useNextPages } = await import('../use-next-pages');

const page = () => vi.fn(() => Promise.resolve());
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => { vi.useFakeTimers(); touch = undefined; resting = true; waiting.length = 0; lite.on = false; });
afterEach(() => { vi.useRealTimers(); });

it('gets the pages ready one after the other, a moment after the first swipe has come to rest', async () => {
  let done = () => {};
  const first = vi.fn(() => new Promise<void>(resolve => { done = resolve; }));
  const second = page();
  renderHook(() => useNextPages(first, second));
  touch!();
  await pass(1000);
  expect(first).not.toHaveBeenCalled();
  await pass(600);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).not.toHaveBeenCalled();
  done();
  await pass(0);
  expect(second).toHaveBeenCalledTimes(1);
});

it('waits while the page moves, and goes on when one page fails', async () => {
  resting = false;
  const first = vi.fn(() => Promise.reject(new Error('offline')));
  const second = page();
  renderHook(() => useNextPages(first, second));
  touch!();
  await pass(5000);
  expect(first).not.toHaveBeenCalled();
  waiting.shift()!();
  await pass(0);
  expect(first).toHaveBeenCalledTimes(1);
  waiting.shift()!();
  expect(second).toHaveBeenCalledTimes(1);
});

it('also starts for somebody who only looks, once', async () => {
  const first = page();
  renderHook(() => useNextPages(first));
  await pass(5000);
  expect(first).not.toHaveBeenCalled();
  await pass(1100);
  expect(first).toHaveBeenCalledTimes(1);
  expect(touch).toBeUndefined();
});

it('leaves a page that was left, a data saver and a slow line alone', async () => {
  const first = page();
  renderHook(() => useNextPages(first)).unmount();
  await pass(10_000);
  lite.on = true;
  renderHook(() => useNextPages(first));
  await pass(10_000);
  expect(first).not.toHaveBeenCalled();
});
