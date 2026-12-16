import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { WatchDiscussion } from './WatchDiscussion';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function post(open = true, rail = true, aspect?: number) {
  return (
    <div data-app-columns>
      <aside data-desktop-left-rail />
      <main data-watch-body>
        <div data-media-full data-watch-aspect={aspect}>
          <div data-video-picture><video /></div>
        </div>
        <WatchDiscussion open={open} label="Discussion">
          <textarea />
        </WatchDiscussion>
      </main>
      {rail && <aside data-desktop-right-rail>
        <div data-rail-panels />
      </aside>}
    </div>
  );
}

it('keeps the same video, navigation, sidebar and draft through a late rail and close/reopen', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const width = this.hasAttribute('data-desktop-right-rail') ? 320 : 681;
    return { top: 0, left: 0, width, height: 384, right: width, bottom: 384, x: 0, y: 0, toJSON: () => ({}) };
  });
  const { container, rerender, unmount } = render(post(true, false));
  const input = container.querySelector('textarea')!;
  const video = container.querySelector('video');
  const left = container.querySelector('[data-desktop-left-rail]');
  fireEvent.change(input, { target: { value: 'still typing' } });
  rerender(post());
  await waitFor(() => expect(container.querySelector('[data-rail-discussion] textarea')).toBe(input));
  const panels = container.querySelector('[data-rail-panels]');
  rerender(post(false));
  expect(input.closest('aside')!.hidden).toBe(true);
  rerender(post());
  expect(input.closest('aside')!.hidden).toBe(false);
  expect(container.querySelector('textarea')).toBe(input);
  expect(input.value).toBe('still typing');
  expect(container.querySelector('video')).toBe(video);
  expect(container.querySelector('[data-desktop-left-rail]')).toBe(left);
  expect(container.querySelector('[data-rail-panels]')).toBe(panels);
  unmount();
  expect(input.isConnected).toBe(false);
});

it('uses only the spare portrait area and returns to the rail if the picture needs that space', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const height = this.hasAttribute('data-video-picture') ? 497 : 544;
    return { top: 0, left: 0, width: 681, height, right: 681, bottom: height, x: 0, y: 0, toJSON: () => ({}) };
  });
  const { container, rerender } = render(post(true, true, 9 / 16));
  const input = container.querySelector('textarea');
  const gap = container.querySelector<HTMLElement>('[data-watch-anchor]')!;
  expect(gap.querySelector('textarea')).toBe(input);
  expect(gap.style.left).toBe('296px');
  expect(gap.style.width).toBe('385px');
  expect(gap.style.height).toBe('497px');
  for (const ratio of [0.95, 16 / 9]) {
    rerender(post(true, true, ratio));
    await waitFor(() => expect(container.querySelector('[data-rail-discussion] textarea')).toBe(input));
    expect(gap.style.height).toBe('544px');
  }
});

it('tracks live and replay frames without a picture wrapper or a new chat mount', () => {
  let refresh!: () => void;
  let height = 383;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { refresh = callback; }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const frame = this.hasAttribute('data-media-full');
    const top = frame ? 116 : 56;
    const h = frame ? height : 540;
    const width = this.hasAttribute('data-desktop-right-rail') ? 320 : 681;
    return { top, left: 0, width, height: h, right: width, bottom: top + h, x: 0, y: top, toJSON: () => ({}) };
  });
  const { container } = render(
    <div data-app-columns>
      <main data-feed-item>
        <div data-watch-body data-live-card>
          <div data-media-full><video /></div>
          <WatchDiscussion open label="Live Chat"><textarea /></WatchDiscussion>
        </div>
      </main>
      <aside data-desktop-right-rail />
    </div>,
  );
  const card = container.querySelector<HTMLElement>('[data-feed-item]')!;
  const slot = card.querySelector<HTMLElement>('[data-watch-anchor]')!;
  const input = slot.querySelector('textarea')!;
  const video = card.querySelector('video')!;
  expect(card.hasAttribute('data-watch-joined')).toBe(true);
  expect(slot.style.top).toBe('60px');
  expect(slot.style.height).toBe('383px');
  expect(slot.style.width).toBe('300px');
  height = 257;
  refresh();
  expect(slot.style.height).toBe('257px');

  Object.defineProperties(video, {
    videoWidth: { value: 360, configurable: true },
    videoHeight: { value: 640, configurable: true },
  });
  height = 505;
  fireEvent.loadedMetadata(video);
  expect(card.hasAttribute('data-watch-joined')).toBe(false);
  expect(slot.closest('[data-watch-split]')).toBeTruthy();
  expect(slot.style.left).toBe('348.5px');
  expect(slot.style.width).toBe('332.5px');
  expect(slot.style.height).toBe('505px');

  Object.defineProperty(video, 'videoWidth', { value: 1280 });
  fireEvent.resize(video);
  expect(card.hasAttribute('data-watch-joined')).toBe(true);
  expect(slot.closest('[data-watch-split]')).toBeNull();
  expect(card.querySelector('video')).toBe(video);
  expect(card.querySelector('textarea')).toBe(input);
});
