// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimHandoffVideo, releaseHandoffVideo } from '@/lib/video-handoff';
import { closeDock, dockWatch, getDock, setDockSlot } from '@/lib/watch-dock';

vi.mock('@/lib/video-playback-manager', () => ({ videoPlaybackManager: {
  register: vi.fn(), unregister: vi.fn(), stop: vi.fn(), play: vi.fn(), playMuted: vi.fn(), claimAudio: vi.fn(),
} }));
vi.mock('@/lib/hls-vod', () => ({ clearVideoSource: vi.fn() }));

let sequence = 0;
function setup(paused = false) {
  const watch = { id: String(++sequence), path: '/app/post/' + sequence };
  history.replaceState(null, '', watch.path);
  const dock = document.createElement('div');
  dock.dataset.watchDock = '';
  setDockSlot(dock);
  const { el, token } = claimHandoffVideo(watch.id, document.createElement('div'));
  Object.defineProperty(el, 'paused', { configurable: true, value: paused });
  el.pause = vi.fn();
  el.currentTime = 42;
  return { watch, dock, el, token };
}

afterEach(() => {
  setDockSlot(null);
  history.replaceState(null, '', '/');
});

describe('Immersive desktop video', () => {
  it('keeps one element through exit, cached feed mount and restore', () => {
    const { watch, dock, el, token } = setup();
    expect(dockWatch(watch, el)).toBe(false);
    history.replaceState(null, '', '/app/explore');
    expect(dockWatch(watch, el)).toBe(true);
    releaseHandoffVideo(watch.id, token);
    const preview = claimHandoffVideo(watch.id, document.createElement('div'));
    expect(el.parentNode).toBe(dock);
    const slot = document.createElement('div');
    slot.dataset.watchPage = '';
    const restored = claimHandoffVideo(watch.id, slot);
    expect(restored.el).toBe(preview.el);
    expect(restored.el.currentTime).toBe(42);
    expect(el.parentNode).toBe(slot);
    expect(el.pause).not.toHaveBeenCalled();
    expect(getDock()).toBeNull();
    releaseHandoffVideo(watch.id, restored.token);
    releaseHandoffVideo(watch.id, preview.token);
  });

  it('requires manual docking when paused and stops on close', () => {
    const { watch, el, token } = setup(true);
    history.replaceState(null, '', '/images');
    expect(dockWatch(watch, el)).toBe(false);
    expect(dockWatch(watch, el, true)).toBe(true);
    closeDock();
    expect(el.pause).toHaveBeenCalled();
    expect(getDock()).toBeNull();
    releaseHandoffVideo(watch.id, token);
  });

  it('leaves native picture in picture alone', () => {
    const { watch, el, token } = setup();
    Object.defineProperty(el, 'webkitPresentationMode', { value: 'picture-in-picture', configurable: true });
    expect(dockWatch(watch, el, true)).toBe(false);
    Object.defineProperty(el, 'webkitPresentationMode', { value: 'inline' });
    releaseHandoffVideo(watch.id, token);
  });
});
