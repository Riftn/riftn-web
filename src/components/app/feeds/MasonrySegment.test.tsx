import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MasonrySegment } from './MasonrySegment';

vi.mock('../cards/AdSlotCard', () => ({ default: () => null }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('keeps fixed column widths and natural heights as neighbours load and carousels split rows', () => {
  let resize!: ResizeObserverCallback;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  const cards = [0, 1, 2, 3].map(id => <div key={id} data-testid={id} data-feed-video-frame />);
  const grid = (count: number) => <MasonrySegment items={cards.slice(0, count)} estimates={[500, 500, 500, 500]} colCount={3} />;
  const view = render(grid(4));
  const slot = (i: number) => screen.getByTestId(String(i)).parentElement!;
  const container = slot(0).parentElement!;
  const measure = (width: number, heights: number[]) => act(() => resize([
    { target: container, contentRect: { width } },
    ...heights.map((height, index) => ({ target: slot(index), contentRect: { height } })),
  ] as unknown as ResizeObserverEntry[], {} as ResizeObserver));
  Object.defineProperty(screen.getByTestId('0'), 'offsetHeight', { value: 400 });
  measure(924, [530, 490, 510, 300]);
  expect(slot(0).style.width).toBe('300px');
  expect(slot(0).hasAttribute('data-masonry-trim')).toBe(false);
  expect(slot(3).style.transform).toBe('translate(312px, 502px)');
  measure(924, [530, 600, 620, 300]);
  expect(slot(3).style.transform).toBe('translate(0px, 542px)');
  view.rerender(grid(2));
  measure(924, [530, 490]);
  expect(slot(0).style.width).toBe('300px');
  expect(slot(1).style.width).toBe('300px');
  measure(0, [0, 0]);
  expect(slot(0).style.width).toBe('300px');
  measure(1224, [590, 540]);
  expect(slot(0).style.width).toBe('400px');
});
