import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useTabIndicator } from '../use-tab-indicator';

let layerWidth = 600, layerHeight = 36, buttonWidth = 90;
let frameId = 0;
const frames = new Map<number, FrameRequestCallback>();
const observers = new Set<() => void>();
const box = (x: number, width: number, height: number) => ({ x, y: 8, left: x, top: 8, right: x + width, bottom: 8 + height, width, height, toJSON: () => ({}) }) as DOMRect;

function Row({ tab = 'home', collapsed = false }: { tab?: string; collapsed?: boolean }) {
  const { layerRef, setRef, rect } = useTabIndicator(tab, collapsed);
  return <>
    <div ref={layerRef} data-testid="layer">
      <button data-feed-tab-btn ref={setRef('home')} data-testid="tab">Home</button>
      <button data-feed-tab-btn ref={setRef('images')} data-testid="images">Images</button>
    </div>
    <output data-testid="rect">{JSON.stringify(rect)}</output>
  </>;
}
const page = (active: boolean) => <CachedPageActiveContext.Provider value={active}><Row /></CachedPageActiveContext.Provider>;
const rect = () => JSON.parse(screen.getByTestId('rect').textContent!);
const frame = () => {
  const pending = [...frames.values()];
  frames.clear();
  pending.forEach(callback => callback(performance.now()));
};
const resize = () => act(() => {
  observers.forEach(notify => notify());
  frame();
});

beforeEach(() => {
  layerWidth = 600; layerHeight = 36; buttonWidth = 90;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++frameId, callback); return frameId; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('ResizeObserver', class {
    notify: () => void;
    constructor(callback: ResizeObserverCallback) { this.notify = () => callback([], this as unknown as ResizeObserver); observers.add(this.notify); }
    observe() {}
    disconnect() { observers.delete(this.notify); }
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.dataset.testid === 'layer' ? box(240, layerWidth, layerHeight) : box(this.dataset.testid === 'images' ? 370 : 280, buttonWidth, 36);
  });
});
afterEach(() => { delete document.documentElement.dataset.theme; cleanup(); frames.clear(); observers.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it.each(['zero-width', 'zero-height', 'zero-button'])('retains the last visible selection during %s layout', kind => {
  render(page(true));
  const before = rect();
  if (kind === 'zero-width') { layerWidth = 0; buttonWidth = 48; }
  if (kind === 'zero-height') layerHeight = 0;
  if (kind === 'zero-button') buttonWidth = 0;
  resize();
  expect(rect()).toEqual(before);
});

it('preserves geometry in a cached route and measures its restored layout before a frame', () => {
  const view = render(page(true));
  const before = rect();
  layerWidth = 24; buttonWidth = 48;
  view.rerender(page(false));
  resize();
  expect(rect()).toEqual(before);
  layerWidth = 720; buttonWidth = 110;
  view.rerender(page(true));
  expect(rect()).toMatchObject({ width: 110, height: 36, x: 40, ready: true });
});

it('ignores an independently hidden tab row even if its dimensions are nonzero', () => {
  render(page(true));
  resize();
  const before = rect();
  screen.getByTestId('layer').style.visibility = 'hidden';
  buttonWidth = 48;
  resize();
  expect(rect()).toEqual(before);
});

it.each(['minimal', 'system'])('tracks the feed drag target after a %s tab switch', theme => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
  document.documentElement.dataset.theme = theme;
  const feed = (tab: string, collapsed = false) => <div data-feed-nav><Row tab={tab} collapsed={collapsed} /></div>;
  const view = render(feed('home'));
  resize();
  view.rerender(feed('images'));
  expect(rect()).toMatchObject({ x: 130, ready: true });

  const reads = vi.mocked(HTMLElement.prototype.getBoundingClientRect);
  reads.mockClear();
  for (let i = 0; i < 10; i++) act(frame);
  expect(reads).toHaveBeenCalledTimes(theme === 'minimal' ? 0 : 20);

  buttonWidth = 110;
  resize();
  expect(rect().width).toBe(110);
  view.rerender(feed('images', true));
  expect(frames.size).toBeGreaterThan(0);
});

it('keeps tracking Minimal tabs outside the feed nav', () => {
  document.documentElement.dataset.theme = 'minimal';
  const view = render(<Row />);
  resize();
  view.rerender(<Row tab="images" />);
  expect(frames.size).toBeGreaterThan(0);
});

it('marks the chosen tab of a page that is still hidden behind its placeholder', () => {
  function HiddenPage({ shown }: { shown: boolean }) {
    return <div style={{ visibility: shown ? 'visible' : 'hidden' }}><Row /></div>;
  }
  const view = render(<HiddenPage shown={false} />);
  resize();
  view.rerender(<HiddenPage shown />);
  expect(rect()).toMatchObject({ x: 40, width: 90, ready: true });
});

it('marks the tab a link opens while the page is still behind its placeholder', () => {
  const { rerender } = render(<Row />);
  resize();
  const layer = screen.getByTestId('layer');
  layer.style.visibility = 'hidden';
  rerender(<Row tab="images" />);
  resize();
  const picked = rect();
  expect(picked.x).toBeGreaterThan(100);
  layerWidth = 500; buttonWidth = 48;
  resize();
  expect(rect()).toEqual(picked);
});
