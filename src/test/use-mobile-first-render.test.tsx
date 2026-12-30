import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { renderHook, act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { useIsTabletOrMobile } from '@/hooks/use-viewport-query';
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

it('updates separate consumers on the first event when crossing multiple breakpoints', () => {
  const query = (matches: boolean) => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  const desktop = query(true);
  const tablet = query(false);
  const phone = query(false);
  vi.stubGlobal('matchMedia', (q: string) => q.includes('1024') ? desktop : q.includes('1023') ? tablet : phone);
  const rail = renderHook(useIsDesktopViewport);
  const card = renderHook(useIsTabletOrMobile);
  const controls = renderHook(useIsMobile);
  act(() => {
    desktop.matches = false;
    tablet.matches = phone.matches = true;
    desktop.addEventListener.mock.calls[0][1]();
  });
  expect(rail.result.current).toBe(false);
  expect(card.result.current).toBe(true);
  expect(controls.result.current).toBe(true);
  rail.unmount();
  card.unmount();
  controls.unmount();
});

it('settles on the latest size when a drag reverses before commit', () => {
  const query = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', () => query);
  const hook = renderHook(useIsMobile);
  const changed = query.addEventListener.mock.calls[0][1];
  act(() => {
    query.matches = true;
    changed();
    query.matches = false;
    changed();
  });
  expect(hook.result.current).toBe(false);
  hook.unmount();
});

it('skips closed overlays and reopens with the current layout immediately', () => {
  const media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', () => media);
  const renders: boolean[] = [];
  const hook = renderHook((open: boolean) => {
    const phone = useIsMobile(open);
    renders.push(phone);
    return phone;
  }, { initialProps: false });
  expect(media.addEventListener).not.toHaveBeenCalled();
  media.matches = true;
  hook.rerender(true);
  expect(renders[1]).toBe(true);
  expect(media.addEventListener).toHaveBeenCalledTimes(1);
  hook.rerender(false);
  expect(media.removeEventListener).toHaveBeenCalledTimes(1);
  media.matches = false;
  renders.length = 0;
  hook.rerender(true);
  expect(renders[0]).toBe(false);
  hook.unmount();
});
