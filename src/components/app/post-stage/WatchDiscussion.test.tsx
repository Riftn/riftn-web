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
  // A 768px tall window: the clip is the feed's 576px tall (75%), not the
  // shorter picture the page measured, so comments get the rest.
  const body = container.querySelector<HTMLElement>('[data-watch-body]')!;
  expect(body.hasAttribute('data-watch-tall')).toBe(true);
  expect(body.style.getPropertyValue('--watch-tall-height')).toBe('576px');
  expect(body.style.getPropertyValue('--watch-picture-width')).toBe('324px');
  expect(gap.style.left).toBe('340px');
  expect(gap.style.width).toBe('341px');
  expect(gap.style.height).toBe('576px');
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
    const width = this.hasAttribute('data-desktop-right-rail') ? 320
      : frame && this.closest('[data-watch-split]') ? Math.min(332.5, height * 9 / 16) : 681;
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
  expect(slot.style.left).toBe('300.0625px');
  expect(slot.style.width).toBe('380.9375px');
  expect(slot.style.height).toBe('505px');
  height = 640;
  refresh();
  expect(slot.style.left).toBe('348.5px');
  expect(slot.style.width).toBe('332.5px');

  Object.defineProperty(video, 'videoWidth', { value: 1280 });
  fireEvent.resize(video);
  expect(card.hasAttribute('data-watch-joined')).toBe(true);
  expect(slot.closest('[data-watch-split]')).toBeNull();
  expect(card.querySelector('video')).toBe(video);
  expect(card.querySelector('textarea')).toBe(input);
});

it('starts with a split behind a wide cover and remembers the actual stream across visits', () => {
  let width = 681;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const w = this.hasAttribute('data-desktop-right-rail') ? 288 : width;
    return { top: 0, left: 0, width: w, height: 480, right: w, bottom: 480, x: 0, y: 0, toJSON: () => ({}) };
  });
  const view = (open: boolean) => (
    <div data-app-columns>
      <main data-feed-item>
        <div data-watch-body data-live-card>
          <div data-media-full data-watch-aspect={16 / 9}><video /></div>
          <WatchDiscussion open={open} streamKey="replay:wide-cover" label="Live Chat"><textarea /></WatchDiscussion>
        </div>
      </main>
      <aside data-desktop-right-rail />
    </div>
  );
  const { container, rerender, unmount } = render(view(true));
  const video = container.querySelector('video')!;
  const input = container.querySelector('textarea');
  expect(video.closest('[data-watch-split][data-watch-cover]')).toBeTruthy();
  width = 457;
  rerender(view(false));
  expect(video.closest('[data-watch-joined]')).toBeNull();
  rerender(view(true));
  expect(video.closest('[data-watch-joined]')).toBeTruthy();
  expect(container.querySelector('textarea')).toBe(input);
  Object.defineProperties(video, { videoWidth: { value: 1280 }, videoHeight: { value: 720 } });
  fireEvent.loadedMetadata(video);
  expect(video.closest('[data-watch-cover]')).toBeNull();
  expect(video.closest('[data-watch-split]')).toBeNull();
  unmount();
  const revisit = render(view(true));
  expect(revisit.container.querySelector('[data-watch-split]')).toBeNull();
  expect(revisit.container.querySelector('[data-watch-joined]')).toBeTruthy();
});

it('leaves the page width to the opened post when a related video has its own room', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const view = (related: boolean) => (
    <div data-post-overlay=""><div data-post-page="">
      <div data-app-columns=""><div data-desktop-right-rail="" />
        <div data-feed-item=""><div data-watch-body="">
          <WatchDiscussion open label="Comments"><textarea /></WatchDiscussion>
        </div></div>
        {related && <div data-feed-item=""><div data-watch-body="">
          <WatchDiscussion open inlineOnly label="Related"><textarea /></WatchDiscussion>
        </div></div>}
      </div>
    </div></div>
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { top: 0, left: 0, width: this.hasAttribute('data-desktop-right-rail') ? 288 : 583, height: 500, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) };
  });
  const { container, rerender } = render(view(false));
  const page = container.querySelector<HTMLElement>('[data-post-page]')!;
  expect(page.style.getPropertyValue('--watch-extension')).toBe('284px');
  rerender(view(true));
  expect(page.style.getPropertyValue('--watch-extension')).toBe('284px');
  rerender(view(false));
  expect(page.style.getPropertyValue('--watch-extension')).toBe('284px');
});

it('opens a live in its known shape before the video loads', () => {
  const view = (streamAspect?: number) => (
    <div data-app-columns><main data-feed-item><div data-watch-body data-live-card>
      <div data-media-full><video /></div>
      <WatchDiscussion open streamKey="live:unseen" streamAspect={streamAspect} label="Live Chat"><textarea /></WatchDiscussion>
    </div></main></div>
  );
  const { container, rerender } = render(view(16 / 9));
  expect(container.querySelector('[data-watch-split]')).toBeNull();
  rerender(view(9 / 16));
  expect(container.querySelector('[data-watch-split]')).toBeTruthy();
});

it('keeps the shape of a live while its player has no real picture, and follows a real turn', () => {
  const { container } = render(
    <div data-app-columns><main data-feed-item><div data-watch-body data-live-card>
      <div data-media-full><video /></div>
      <WatchDiscussion open streamKey="live:turning" streamAspect={16 / 9} label="Live Chat"><textarea /></WatchDiscussion>
    </div></main></div>
  );
  const video = container.querySelector('video')!;
  const show = (videoWidth: number, videoHeight: number) => {
    Object.defineProperties(video, { videoWidth: { value: videoWidth, configurable: true }, videoHeight: { value: videoHeight, configurable: true } });
    fireEvent(video, new Event('resize'));
  };
  const split = () => !!container.querySelector('[data-watch-split]');
  show(2, 2);
  expect(split()).toBe(false);
  show(720, 1280);
  expect(split()).toBe(true);
  // The source is being swapped: hold the last real shape, not the first one.
  show(0, 0);
  expect(split()).toBe(true);
  show(1280, 720);
  expect(split()).toBe(false);
});
