import React from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { useSwipeBack } from '@/hooks/use-swipe-back';

vi.mock('@/lib/overlay-open', () => ({ isAnyOverlayOpen: () => false, onOverlayChange: () => () => {} }));

// A touch listener on the whole page that may cancel the touch makes every
// swipe in the app wait for the page before the list can move.
const back = vi.fn();
const commit = vi.fn();
function Page() {
  useSwipeBack();
  const { itemProps } = useDragReorder({ ids: ['a', 'b'], onCommit: commit });
  return <div>
    <button data-swipe-back onClick={back}>Back</button>
    <div data-testid="surface" />
    <span {...itemProps('a')} data-testid="item" /><span {...itemProps('b')} />
  </div>;
}
const touch = (on: Element, type: string, x: number, y: number) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const point = { identifier: 1, clientX: x, clientY: y };
  Object.assign(event, { touches: type === 'touchend' ? [] : [point], changedTouches: [point] });
  fireEvent(on, event);
  return event.defaultPrevented;
};

const blocking = new Set<string>();
beforeEach(() => {
  blocking.clear(); back.mockClear(); commit.mockClear();
  window.history.replaceState({ idx: 0 }, '', '/profile');
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })));
  vi.stubGlobal('CSS', { supports: (name: string) => name === 'touch-action' });
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  for (const target of [document, window]) {
    const add = target.addEventListener, remove = target.removeEventListener;
    vi.spyOn(target, 'addEventListener').mockImplementation(function (this: EventTarget, type: string, fn: any, options?: any) {
      if ((type === 'touchmove' || type === 'touchstart') && options?.passive === false) blocking.add(type);
      return add.call(target, type, fn, options);
    } as typeof target.addEventListener);
    vi.spyOn(target, 'removeEventListener').mockImplementation(function (this: EventTarget, type: string, fn: any, options?: any) {
      blocking.delete(type);
      return remove.call(target, type, fn, options);
    } as typeof target.removeEventListener);
  }
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the page scrolls without asking', () => {
  it('puts nothing on the whole page that can hold up a touch', () => {
    render(<BrowserRouter><Page /></BrowserRouter>);
    expect([...blocking]).toEqual([]);
  });

  it('still swipes back, with nothing cancelled', () => {
    const view = render(<BrowserRouter><Page /></BrowserRouter>);
    const surface = view.getByTestId('surface');
    touch(surface, 'touchstart', 150, 300);
    expect(touch(surface, 'touchmove', 175, 302)).toBe(false);
    expect(touch(surface, 'touchmove', 230, 306)).toBe(false);
    touch(surface, 'touchend', 260, 306);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('holds the page only while an item is lifted', () => {
    vi.useFakeTimers();
    const view = render(<BrowserRouter><Page /></BrowserRouter>);
    const item = view.getByTestId('item');
    expect(touch(item, 'touchmove', 10, 10)).toBe(false);
    fireEvent.pointerDown(item, { pointerId: 3, pointerType: 'touch', clientX: 10, clientY: 10 });
    act(() => { vi.advanceTimersByTime(500); });
    expect(blocking.has('touchmove')).toBe(true);
    expect(touch(item, 'touchmove', 14, 10)).toBe(true);
    expect(touch(view.getByTestId('surface'), 'touchmove', 14, 10)).toBe(true);
    fireEvent.pointerUp(item, { pointerId: 3, pointerType: 'touch', clientX: 14, clientY: 10 });
    expect(blocking.has('touchmove')).toBe(false);
    expect(touch(item, 'touchmove', 18, 10)).toBe(false);
  });

  it('lets nobody add one back', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? files(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [join(dir, entry.name)] : []);
    const found = files('src').filter(file =>
      /\b(?:document|window)\.addEventListener\(\s*['"]touch(?:move|start)['"][^;]*passive:\s*false/.test(readFileSync(file, 'utf8')));
    // Added when a scrub starts and gone when the finger lifts.
    expect(found).toEqual([join('src', 'hooks', 'use-video-scrub-zone.ts')]);
  });
});
