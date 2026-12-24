import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useStickToBottom } from '@/hooks/use-stick-to-bottom';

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
