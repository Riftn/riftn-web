import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { followsNewest, useStickToBottom } from '@/hooks/use-stick-to-bottom';

afterEach(() => vi.unstubAllGlobals());

it('pins after layout only while following and tracks added rows incrementally', async () => {
  let deliver!: () => void;
  const observe = vi.fn();
  const unobserve = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: () => void) { deliver = cb; }
    observe = observe;
    unobserve = unobserve;
    disconnect = disconnect;
  });
  const el = document.createElement('div');
  Object.defineProperties(el, { clientHeight: { value: 100 }, scrollHeight: { value: 400 } });
  const ref = { current: el };
  let following = true;
  const hook = renderHook(() => useStickToBottom(ref, () => following));
  expect(el.scrollTop).toBe(0);
  deliver();
  expect(el.scrollTop).toBe(300);
  following = false;
  el.scrollTop = 45;
  const row = document.createElement('div');
  el.append(row);
  await Promise.resolve();
  expect(observe).toHaveBeenCalledWith(row);
  deliver();
  expect(el.scrollTop).toBe(45);
  row.remove();
  await Promise.resolve();
  expect(unobserve).toHaveBeenCalledWith(row);
  hook.unmount();
  expect(disconnect).toHaveBeenCalledOnce();
});

it('keeps following when the list grew under the reader, and stops when the reader goes up', () => {
  const el = document.createElement('div');
  let whole = 400;
  Object.defineProperties(el, { clientHeight: { value: 100 }, scrollHeight: { get: () => whole } });
  el.scrollTop = 300;
  let following = followsNewest(el, true);
  expect(following).toBe(true);
  // A picture landed between the scroll and its report.
  whole = 460;
  following = followsNewest(el, following);
  expect(following).toBe(true);
  // A finger drags it up a pixel at a time.
  for (const top of [299, 298, 297]) { el.scrollTop = top; following = followsNewest(el, following); }
  expect(following).toBe(false);
  // Standing there as more lands is not following again; the end is.
  expect(followsNewest(el, false)).toBe(false);
  el.scrollTop = 360;
  expect(followsNewest(el, false)).toBe(true);
});
