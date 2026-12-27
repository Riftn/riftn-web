import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fitPortraitStream, useFeedFrameAspect } from '@/hooks/use-feed-frame-aspect';

let deliver: (entries: Array<{ target: Element; isIntersecting: boolean }>) => void;
const element = { current: document.createElement('div') };
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof deliver) { deliver = callback; }
    observe() {} unobserve() {} disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const visible = (value: boolean) => act(() => deliver([{ target: element.current, isIntersecting: value }]));

describe('visible feed media frames', () => {
  it('keeps an unknown phone preview steady when a portrait arrives during a pause', () => {
    const view = renderHook(({ ratio, feed }) => useFeedFrameAspect('video:phone-pause', ratio, element, feed),
      { initialProps: { ratio: 1, feed: true } });
    visible(true);
    act(() => window.dispatchEvent(new Event('touchstart')));
    act(() => window.dispatchEvent(new Event('touchend')));
    act(() => vi.advanceTimersByTime(900));
    view.rerender({ ratio: 9 / 16, feed: true });
    expect(view.result.current).toBe(1);
    view.rerender({ ratio: 9 / 16, feed: false });
    expect(view.result.current).toBe(9 / 16);
  });

  it('keeps a desktop broadcast in its original row when a portrait frame arrives at rest', () => {
    const view = renderHook(({ ratio }) => useFeedFrameAspect('replay:late-portrait', ratio, element),
      { initialProps: { ratio: 16 / 9 } });
    visible(true);
    act(() => vi.advanceTimersByTime(1800));
    view.rerender({ ratio: 9 / 16 });
    expect(view.result.current).toBe(16 / 9);
    const fit = fitPortraitStream(view.result.current, 720 / 1280);
    expect(fit.aspect).toBe(9 / 16);
    for (const width of [679, 1200]) {
      const height = Math.min(width / view.result.current, 547);
      const playerWidth = Math.min(width * fit.widthFraction, 547 * fit.aspect);
      expect(playerWidth / fit.aspect).toBeCloseTo(height);
    }
    view.unmount();
    const watch = renderHook(() => useFeedFrameAspect('replay:late-portrait', 9 / 16, element, false));
    expect(watch.result.current).toBe(9 / 16);
  });

  it('keeps the full width of a matching portrait or a landscape stream', () => {
    expect(fitPortraitStream(9 / 16, 9 / 16)).toEqual({ aspect: 9 / 16, widthFraction: 1 });
    expect(fitPortraitStream(16 / 9, 4 / 3)).toEqual({ aspect: 16 / 9, widthFraction: 1 });
  });

  it('keeps a visible desktop replay steady through wheel stops, adoption and remount', () => {
    const renders = vi.fn();
    const view = renderHook(({ ratio, inline }) => {
      renders();
      return useFeedFrameAspect('video:desktop-replay', ratio, element, inline);
    }, { initialProps: { ratio: 16 / 9, inline: true } });
    const initial = renders.mock.calls.length;
    visible(true);
    expect(renders).toHaveBeenCalledTimes(initial);
    act(() => window.dispatchEvent(new Event('wheel')));
    view.rerender({ ratio: 9 / 16, inline: true });
    act(() => vi.advanceTimersByTime(750));
    expect(view.result.current).toBe(16 / 9);
    view.rerender({ ratio: 1, inline: true });
    expect(view.result.current).toBe(16 / 9);
    view.rerender({ ratio: 9 / 16, inline: false });
    expect(view.result.current).toBe(9 / 16);
    view.rerender({ ratio: 9 / 16, inline: true });
    expect(view.result.current).toBe(16 / 9);
    view.unmount();
    const returned = renderHook(() => useFeedFrameAspect('video:desktop-replay', 9 / 16, element));
    expect(returned.result.current).toBe(16 / 9);
  });

  it('waits for wheel momentum and a held touch before correcting a portrait fallback', () => {
    const view = renderHook(({ measured }: { measured: number | null }) =>
      useFeedFrameAspect('scrolling-web-portrait', measured ?? 16 / 9, element, true, measured), {
      initialProps: { measured: null },
    });
    visible(true);
    act(() => window.dispatchEvent(new Event('wheel')));
    view.rerender({ measured: 9 / 16 });
    expect(view.result.current).toBe(16 / 9);
    act(() => vi.advanceTimersByTime(400));
    act(() => window.dispatchEvent(new Event('touchstart')));
    act(() => vi.advanceTimersByTime(1000));
    expect(view.result.current).toBe(16 / 9);
    act(() => window.dispatchEvent(new Event('touchend')));
    act(() => vi.advanceTimersByTime(500));
    expect(view.result.current).toBe(9 / 16);
    view.unmount();
    const returned = renderHook(() => useFeedFrameAspect('scrolling-web-portrait', 16 / 9, element));
    expect(returned.result.current).toBe(9 / 16);
  });
  it('corrects a frozen fallback when a portrait video reports its real shape', () => {
    const view = renderHook(({ measured }: { measured: number | null }) =>
      useFeedFrameAspect('resolved-web-portrait', measured ?? 16 / 9, element, true, measured), {
      initialProps: { measured: null },
    });
    visible(true);
    expect(view.result.current).toBe(16 / 9);
    view.rerender({ measured: 9 / 16 });
    expect(view.result.current).toBe(9 / 16);
    view.unmount();
    const recycled = renderHook(() => useFeedFrameAspect('resolved-web-portrait', 16 / 9, element));
    expect(recycled.result.current).toBe(9 / 16);
  });

  it('holds every slide in a visible gallery, including hidden horizontal neighbours', () => {
    const view = renderHook(({ ratio }) => [
      useFeedFrameAspect('gallery-first', ratio, element),
      useFeedFrameAspect('gallery-neighbour', ratio, element),
    ], { initialProps: { ratio: 1 } });
    visible(true);
    view.rerender({ ratio: 0.5 });
    expect(view.result.current).toEqual([1, 1]);
  });
  it('prepares dimensions offscreen, then holds through metadata, scroll-back and remount', () => {
    const view = renderHook(({ ratio }) => useFeedFrameAspect('prepared-video', ratio, element), { initialProps: { ratio: 16 / 9 } });
    visible(false);
    view.rerender({ ratio: 9 / 16 });
    expect(view.result.current).toBe(9 / 16);
    visible(true);
    view.rerender({ ratio: 1 });
    expect(view.result.current).toBe(9 / 16);
    visible(false);
    view.rerender({ ratio: 2 });
    visible(true);
    expect(view.result.current).toBe(9 / 16);
    view.unmount();
    const returned = renderHook(() => useFeedFrameAspect('prepared-video', 2, element));
    expect(returned.result.current).toBe(9 / 16);
  });

  it('holds a prepared grid frame when metadata arrives during the wheel gesture that reveals it', () => {
    const view = renderHook(({ ratio }) => useFeedFrameAspect('grid-motion', ratio, element),
      { initialProps: { ratio: 2.27 } });
    visible(false);
    act(() => window.dispatchEvent(new Event('wheel')));
    view.rerender({ ratio: 2.09 });
    expect(view.result.current).toBe(2.27);
    visible(true);
    act(() => vi.advanceTimersByTime(750));
    view.rerender({ ratio: 2.09 });
    expect(view.result.current).toBe(2.27);
  });

  it('keeps a recycled row steady when a wheel gesture outruns visibility delivery', () => {
    const first = renderHook(() => useFeedFrameAspect('video:fast-return', 16 / 9, element));
    visible(false);
    act(() => window.dispatchEvent(new Event('wheel')));
    const next = renderHook(() => useFeedFrameAspect('video:fast-return', 9 / 16, element));
    expect(next.result.current).toBe(16 / 9);
    first.unmount();
    act(() => vi.advanceTimersByTime(750));
    expect(next.result.current).toBe(16 / 9);
  });

  it('retains the last prepared size if the original card left before its first intersection', () => {
    const first = renderHook(({ ratio }) => useFeedFrameAspect('video:offscreen-return', ratio, element),
      { initialProps: { ratio: 1 } });
    visible(false);
    first.rerender({ ratio: 16 / 9 });
    first.unmount();
    const next = renderHook(() => useFeedFrameAspect('video:offscreen-return', 9 / 16, element));
    expect(next.result.current).toBe(16 / 9);
  });

  it('keeps a cold visible image frame steady when decoding finishes before visibility delivery', () => {
    const view = renderHook(({ ratio }) => useFeedFrameAspect('cold-image', ratio, element), { initialProps: { ratio: 1 } });
    view.rerender({ ratio: 0.5 });
    expect(view.result.current).toBe(1);
    visible(true);
    expect(view.result.current).toBe(1);
  });

  it('resets for different media and lets the post viewer use its true dimensions', () => {
    const view = renderHook(({ key, ratio, enabled }) => useFeedFrameAspect(key, ratio, element, enabled), {
      initialProps: { key: 'recycled-one', ratio: 0.5, enabled: true },
    });
    visible(true);
    view.rerender({ key: 'recycled-two', ratio: 2, enabled: true });
    expect(view.result.current).toBe(2);
    view.rerender({ key: 'recycled-one', ratio: 1.5, enabled: false });
    expect(view.result.current).toBe(1.5);
  });
});
