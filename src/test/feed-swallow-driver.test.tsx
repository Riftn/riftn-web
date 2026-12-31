import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFeedSwallowClip } from '@/hooks/use-feed-swallow-clip';

afterEach(() => {
  (document.scrollingElement || document.documentElement).scrollTop = 0;
  cleanup(); document.body.innerHTML = ''; delete document.documentElement.dataset.theme; vi.unstubAllGlobals();
});

function fixture(timeline = false, contentTop = -100, measureAfterLayout = false) {
  const callbacks: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => { callbacks.push(callback); return callbacks.length; }));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  let deliver!: () => void;
  const observe = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { deliver = callback; }
    observe = observe;
    unobserve() {}
    disconnect() {}
  });
  document.documentElement.dataset.theme = 'system';
  const outer = document.createElement('div');
  outer.dataset.feedNavOuter = ''; outer.style.position = 'sticky'; outer.style.top = '0px'; outer.style.transform = 'none';
  outer.getBoundingClientRect = () => ({ top: 0, height: 56 } as DOMRect);
  outer.getAnimations = () => [];
  const pill = document.createElement('div'); pill.dataset.feedNav = '';
  Object.defineProperty(pill, 'offsetParent', { value: document.body });
  pill.getBoundingClientRect = () => ({ top: 8, bottom: 44, left: 12, right: 378, width: 366, height: 36 } as DOMRect);
  outer.append(pill);
  const content = document.createElement('div');
  const bounds = document.createElement('div'); bounds.dataset.feedSwallowBounds = '';
  const cutLayer = document.createElement('div'); cutLayer.dataset.feedSwallowCut = '';
  const motion = document.createElement('div'); motion.dataset.feedSwallowMotion = '';
  const inverseNavLayer = document.createElement('div'); inverseNavLayer.dataset.feedSwallowContent = '';
  motion.append(inverseNavLayer); cutLayer.append(motion); content.append(cutLayer); bounds.append(content);
  content.getBoundingClientRect = () => ({ top: contentTop, left: 0, width: 390, height: 12000 } as DOMRect);
  cutLayer.getBoundingClientRect = content.getBoundingClientRect;
  document.body.append(outer, bounds);
  const root = document.scrollingElement || document.documentElement;
  Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 12000 });
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: 800 });
  const cancel = vi.fn(); const setKeyframes = vi.fn();
  const animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({ cancel, effect: { setKeyframes } }));
  content.animate = animate as unknown as typeof content.animate;
  motion.animate = animate as unknown as typeof motion.animate;
  vi.stubGlobal('ScrollTimeline', timeline ? class {} : undefined);
  const hook = renderHook(() => useFeedSwallowClip({ current: content }, '[data-feed-nav]', [], { measureAfterLayout }));
  return { callbacks, content, cutLayer, animate, cancel, hook, deliver, observe };
}

it('coalesces Home attribute changes into a post-layout measurement', async () => {
  const { callbacks, content, observe, deliver } = fixture(false, -100, true);
  const measure = vi.spyOn(content, 'getBoundingClientRect');
  document.documentElement.dataset.theme = 'glass';
  await Promise.resolve();
  expect(observe).toHaveBeenCalledWith(document.documentElement);
  expect(callbacks).toHaveLength(0);
  expect(measure).not.toHaveBeenCalled();
  deliver();
  expect(measure).toHaveBeenCalled();
});

it('applies the fallback before the first paint and has no idle frame tail', () => {
  const { content, cutLayer, callbacks } = fixture();
  // The frame fallback shifts the cut layers too: clip-path would be a
  // backdrop root and leave the frosted cards inside showing the canvas sharp.
  expect(content.style.clipPath).toBe('');
  expect(cutLayer.style.clipPath).toBe('');
  expect(cutLayer.style.translate).toBe('0 112.00px');
  expect(cutLayer.style.overflow).toBe('clip');
  expect((cutLayer.firstElementChild as HTMLElement).style.translate).toBe('0 -112.00px');
  expect(content.dataset.feedSwallowDriver).toBe('frame');
  expect(callbacks).toHaveLength(0);
  act(() => window.dispatchEvent(new Event('scroll')));
  expect(callbacks).toHaveLength(1);
  act(() => callbacks[0](0));
  expect(callbacks).toHaveLength(1);
});

it('keeps the page as long as its posts while the fallback follows the scroll', () => {
  // The shifted layer's bottom edge sinks below the page by the scroll
  // distance. Unclipped, the document grew just as fast and a flick went on
  // past the last post into an empty screen.
  const { content, hook } = fixture();
  expect(content.style.overflowY).toBe('clip');
  // Sideways stays open: the desktop post page hangs a little over its edges.
  expect(content.style.overflowX).toBe('');
  hook.unmount();
  expect(content.style.overflowY).toBe('');
});

it('opens the cut ahead of a page on its way back up, and closes it at rest', () => {
  // The page does not wait for this frame, so without the head start the next
  // post showed as a gap under the pill, as high as the page was fast.
  const { callbacks, cutLayer } = fixture();
  const root = document.scrollingElement || document.documentElement;
  // The layer carries its own shift, as it does on a page.
  cutLayer.getBoundingClientRect = () => ({ top: -100 + parseFloat(cutLayer.style.translate.split(' ')[1] || '0') } as DOMRect);
  const scrollTo = (top: number) => {
    root.scrollTop = top;
    act(() => window.dispatchEvent(new Event('scroll')));
    act(() => callbacks[callbacks.length - 1](0));
  };
  scrollTo(400);
  expect(cutLayer.style.translate).toBe('0 112.00px');
  scrollTo(370);
  expect(cutLayer.style.translate).toBe('0 52.00px');
  // Nothing moved since: the frame it asked for puts the cut back.
  act(() => callbacks[callbacks.length - 1](0));
  expect(cutLayer.style.translate).toBe('0 112.00px');
  const frames = callbacks.length;
  act(() => callbacks[callbacks.length - 1](0));
  expect(callbacks).toHaveLength(frames);
});

it('does not close the page off while the cut lifts the layer up', () => {
  const { content } = fixture(false, 500);
  expect(content.style.overflowY).toBe('');
});

it('does not wake the cut for an unrelated chat scroller', () => {
  const { callbacks } = fixture();
  const chat = document.createElement('div'); document.body.append(chat);
  act(() => chat.dispatchEvent(new Event('scroll')));
  expect(callbacks).toHaveLength(0);
});

it('lets the scroll timeline own fast scrolling and cancels it on unmount', () => {
  const { content, cutLayer, callbacks, animate, cancel, hook } = fixture(true);
  expect(animate).toHaveBeenCalledTimes(2);
  const frames = animate.mock.calls[0][0] as Keyframe[];
  expect(frames[0].transform).toBe('translateY(0px)');
  expect(frames[frames.length - 1]?.transform).toBe('translateY(11200px)');
  expect(content.dataset.feedSwallowDriver).toBe('scroll-transform');
  expect(content.style.clipPath).toBe('');
  // Shift + overflow clip, never clip-path: clip-path is a backdrop root and
  // would stop every frosted card inside from blurring the theme canvas.
  expect(cutLayer.style.clipPath).toBe('');
  expect(cutLayer.style.translate).toBe('0 112.00px');
  expect(cutLayer.style.overflow).toBe('clip');
  expect((cutLayer.firstElementChild as HTMLElement).style.translate).toBe('0 -112.00px');
  expect(cutLayer.style.paddingBottom).toBe('');
  expect(content.style.display).toBe('');
  act(() => window.dispatchEvent(new Event('scroll')));
  expect(callbacks).toHaveLength(0);
  hook.unmount();
  expect(cutLayer.style.translate).toBe('');
  expect(cutLayer.style.overflow).toBe('');
  expect(cancel).toHaveBeenCalledTimes(2);
  expect(content.dataset.feedSwallowDriver).toBeUndefined();
});

it('ends the timeline at the real scroll range once phone toolbars hide', () => {
  // Hidden toolbars make the window taller than clientHeight and the page's
  // scroll range shorter. Keyframes sized from clientHeight overshot, and on a
  // short profile the cut dropped well below the pinned tab pill.
  vi.stubGlobal('innerHeight', 896);
  const { animate } = fixture(true);
  const frames = animate.mock.calls[0][0] as Keyframe[];
  expect(frames[frames.length - 1]?.transform).toBe('translateY(11104px)');
});

it('keeps content that starts below the cut line, as a profile grid does', () => {
  // The tab bar pins near the top while the grid starts far below it, so the
  // layer lifts by a negative shift. It must grow by the same distance, or its
  // own bottom edge clips the grid away.
  const { content, cutLayer, hook } = fixture(true, 500);
  expect(cutLayer.style.translate).toBe('0 -488.00px');
  expect(cutLayer.style.paddingBottom).toBe('488.00px');
  expect(cutLayer.style.marginBottom).toBe('-488.00px');
  expect(content.style.display).toBe('flow-root');
  hook.unmount();
  expect(cutLayer.style.paddingBottom).toBe('');
  expect(cutLayer.style.marginBottom).toBe('');
  expect(content.style.display).toBe('');
});

it('stops a post that reaches under the search box below that box', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  document.documentElement.dataset.theme = 'system';
  document.body.innerHTML = `<div data-feed-nav-outer style="background-color: rgb(0, 0, 0)"><div data-feed-nav></div></div>
    <aside data-desktop-right-rail><div data-search-bento></div></aside><div id="post" style="overflow-y: auto"></div>`;
  const place = (selector: string, rect: Partial<DOMRect>) => {
    const el = document.querySelector<HTMLElement>(selector)!;
    el.getBoundingClientRect = () => rect as DOMRect;
    return el;
  };
  place('[data-feed-nav-outer]', { top: 0, bottom: 56, height: 56 });
  Object.defineProperty(place('[data-feed-nav]', { top: 8, bottom: 44, height: 36 }), 'offsetParent', { value: document.body });
  place('[data-desktop-right-rail]', { left: 862, width: 288 });
  place('[data-search-bento]', { top: 8, bottom: 44, height: 36 });
  const post = place('#post', { top: 0, left: 231, width: 915, height: 666 });
  post.style.setProperty('--watch-extension', '284px');
  const first = renderHook(() => useFeedSwallowClip({ current: post }, '[data-feed-nav]'));
  expect(post.style.clipPath).toContain('631.00px 56.00px');
  first.unmount();
  // A see-through nav strip hides nothing, so the box itself is the edge.
  document.querySelector<HTMLElement>('[data-feed-nav-outer]')!.style.backgroundColor = 'transparent';
  const second = renderHook(() => useFeedSwallowClip({ current: post }, '[data-feed-nav]'));
  expect(post.style.clipPath).toContain('631.00px 44.00px');
  second.unmount();
});
