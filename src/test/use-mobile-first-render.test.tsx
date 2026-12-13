import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { renderHook, act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useIsMobile } from '@/hooks/use-mobile';
afterEach(() => vi.unstubAllGlobals());
it('renders phone layout immediately and follows breakpoint changes', () => {
  let changed!: () => void;
  const query = { matches: true, addEventListener: (_: string, cb: () => void) => { changed = cb; }, removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', vi.fn(() => query));
  const renders: boolean[] = [];
  const hook = renderHook(() => { const mobile = useIsMobile(); renders.push(mobile); return mobile; });
  expect(renders[0]).toBe(true);
  act(() => { query.matches = false; changed(); });
  expect(hook.result.current).toBe(false);
  hook.unmount();
  expect(query.removeEventListener).toHaveBeenCalledWith('change', changed);
});

it('shares a breakpoint subscription and catches up on cache activation', () => {
  const media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', vi.fn(() => media));
  const first = renderHook(() => useIsMobile());
  let active = true;
  const cached = renderHook(() => useIsMobile(), {
    wrapper: ({ children }) => (
      <CachedPageActiveContext.Provider value={active}>{children}</CachedPageActiveContext.Provider>
    ),
  });
  expect(media.addEventListener).toHaveBeenCalledTimes(1);
  active = false;
  cached.rerender();
  act(() => {
    media.matches = true;
    media.addEventListener.mock.calls[0][1]();
  });
  expect(first.result.current).toBe(true);
  cached.rerender();
  expect(cached.result.current).toBe(false);
  active = true;
  cached.rerender();
  expect(cached.result.current).toBe(true);
  first.unmount();
  expect(media.removeEventListener).not.toHaveBeenCalled();
  cached.unmount();
  expect(media.removeEventListener).toHaveBeenCalledTimes(1);
});
