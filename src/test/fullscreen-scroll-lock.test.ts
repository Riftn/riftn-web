import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { liftFullscreenElement } from '@/hooks/use-video-fullscreen';
import { installScrollFreezeWatchdog } from '@/lib/scroll-freeze-watchdog';

const error = vi.hoisted(() => vi.fn());
vi.mock('@/lib/logger', () => ({ createLogger: () => ({ error }) }));
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); document.body.style.overflow = ''; document.body.style.overflowY = ''; Reflect.deleteProperty(document, 'elementFromPoint'); });

it('preserves a real fullscreen lock but still recovers an orphaned lock after exit', () => {
  vi.useFakeTimers();
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  vi.spyOn(document.body, 'scrollHeight', 'get').mockReturnValue(3000);
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => document.body });
  const parent = document.createElement('section');
  const player = document.createElement('div');
  parent.appendChild(player);
  document.body.appendChild(parent);
  const restore = liftFullscreenElement(player);
  // JSDOM does not expand the overflow shorthand into computed overflowY.
  document.body.style.overflowY = 'hidden';
  const stop = installScrollFreezeWatchdog();
  try {
    vi.advanceTimersByTime(5001);
    expect(document.body.style.overflow).toBe('hidden');
    expect(error).not.toHaveBeenCalled();
    restore();
    expect(player.hasAttribute('data-media-fullscreen')).toBe(false);
    expect(document.body.style.overflow).toBe('');
    document.body.style.overflow = 'hidden';
    vi.advanceTimersByTime(5001);
    expect(document.body.style.overflow).toBe('');
    expect(error).toHaveBeenCalledTimes(1);
  } finally {
    stop();
    if (player.parentNode !== parent) restore();
    parent.remove();
  }
});

it('holds the inline height once before, during and after the desktop hold mounts', () => {
  const style = document.createElement('style');
  style.textContent = readFileSync('src/styles/media-controls.css', 'utf8');
  document.head.append(style);
  const parent = document.createElement('section');
  const frame = document.createElement('div');
  const video = document.createElement('video');
  video.muted = true;
  frame.append(video);
  vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue({ width: 320, height: 180 } as DOMRect);
  parent.append(frame);
  document.body.append(parent);
  const restore = liftFullscreenElement(frame);
  try {
    const placeholder = parent.firstElementChild!;
    expect(getComputedStyle(placeholder).height).toBe('180px');
    expect(getComputedStyle(placeholder).display).not.toBe('none');
    const hold = document.createElement('div');
    hold.setAttribute('data-video-inline-hold', '');
    hold.style.height = '180px';
    parent.append(hold);
    expect(getComputedStyle(placeholder).display).toBe('none');
    expect(getComputedStyle(hold).display).not.toBe('none');
    hold.remove();
    expect(getComputedStyle(placeholder).display).not.toBe('none');
    restore();
    expect(parent.firstElementChild).toBe(frame);
    expect(frame.querySelector('video')).toBe(video);
  } finally {
    restore();
    parent.remove();
    style.remove();
  }
});
