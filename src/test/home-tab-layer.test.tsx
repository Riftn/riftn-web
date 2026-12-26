import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { HomeTabLayer } from '../pages/app/HomeTabLayer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('resizes the selected tab without rendering the feed and follows a new selection', () => {
  let resize = () => {};
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  const renderFeed = vi.fn();
  function Page({ activeTab }: { activeTab: string }) {
    renderFeed();
    return <HomeTabLayer collapsed={false} drag={{
      activeTab, tabValues: ['home', 'videos'], tabButtonPositions: { current: {} },
      isDraggingRef: { current: false }, onTabChange: vi.fn(),
    }}>
      {({ rect, setRef }) => <>
        <button ref={setRef('home')}>Home</button>
        <button ref={setRef('videos')}>Videos</button>
        <output>{rect.x}</output>
      </>}
    </HomeTabLayer>;
  }
  const view = render(<Page activeTab="home" />);
  const home = view.getByText('Home');
  const videos = view.getByText('Videos');
  const bounds = (left: number, width: number) => () => ({ left, top: 0, width, height: 36 } as DOMRect);
  home.parentElement!.getBoundingClientRect = bounds(0, 400);
  home.getBoundingClientRect = bounds(10, 80);
  videos.getBoundingClientRect = bounds(120, 80);
  act(() => resize());
  expect(view.getByRole('status')).toHaveTextContent(/^12$/);
  home.getBoundingClientRect = bounds(20, 80);
  act(() => resize());
  expect(view.getByRole('status')).toHaveTextContent(/^22$/);
  expect(renderFeed).toHaveBeenCalledTimes(1);
  view.rerender(<Page activeTab="videos" />);
  act(() => resize());
  expect(view.getByRole('status')).toHaveTextContent(/^122$/);
  expect(renderFeed).toHaveBeenCalledTimes(2);
});
