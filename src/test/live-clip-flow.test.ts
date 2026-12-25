/** Clip this moment: what the client asks for, and how the page goes quiet for the preview. */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/lib/api/dehub/core', () => ({ ensureFreshToken: vi.fn(async () => 'token') }));
vi.mock('@/lib/api/dehub/content', () => ({ mintPost: vi.fn() }));

import { useQuietPage } from '@/hooks/use-quiet-page';
import { captureLiveClip, CLIP_WAIT_MS, resumeLiveClip, waitForClip } from '@/lib/api/live-clips';

beforeEach(() => invoke.mockReset());
const asked = () => invoke.mock.calls.map(([, { body }]) => body);

describe('capture', () => {
  it('says where in the stream the viewer is', async () => {
    invoke.mockResolvedValue({ data: { clip: { id: 'c' } }, error: null });
    await captureLiveClip(7);
    await captureLiveClip(7, { behind: 40 });
    await captureLiveClip(7, { at: 600 });
    expect(asked()).toEqual([
      { action: 'capture', tokenId: '7' },
      { action: 'capture', tokenId: '7', behind: 40 },
      { action: 'capture', tokenId: '7', at: 600 },
    ]);
  });
});

describe('retrying a cut', () => {
  it('starts one the server lost again', async () => {
    invoke.mockResolvedValue({ data: { clip: { id: 'c', status: 'rendering' } }, error: null });
    expect((await resumeLiveClip('c', 0, 30, '')).status).toBe('rendering');
    expect(asked()).toEqual([{ action: 'render', id: 'c', start: 0, end: 30, title: '' }]);
  });

  it('waits on one still going, and gives the reason when it cannot start', async () => {
    invoke.mockResolvedValueOnce({ data: { error: 'Already cutting' }, error: null });
    invoke.mockResolvedValueOnce({ data: { clip: { id: 'c', status: 'rendering' } }, error: null });
    expect((await resumeLiveClip('c', 0, 30, '')).status).toBe('rendering');
    invoke.mockResolvedValueOnce({ data: { error: 'Too many clips' }, error: null });
    invoke.mockResolvedValueOnce({ data: { clip: { id: 'c', status: 'draft' } }, error: null });
    await expect(resumeLiveClip('c', 0, 30, '')).rejects.toThrow('Too many clips');
  });
});

describe('waiting on a cut', () => {
  it('is patient with a slow one instead of calling it failed', async () => {
    vi.useFakeTimers();
    try {
      const started = Date.now();
      invoke.mockImplementation(async () => ({
        data: { clip: { id: 'c', status: Date.now() - started < 200_000 ? 'rendering' : 'ready' } }, error: null,
      }));
      const done = waitForClip('c', 'rendering', { timeoutMs: CLIP_WAIT_MS.rendering });
      await vi.advanceTimersByTimeAsync(210_000);
      expect((await done).status).toBe('ready');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('quiet page', () => {
  const player = (parent: HTMLElement, duration: number) => {
    const el = document.createElement('video');
    let paused = false;
    Object.defineProperties(el, {
      paused: { get: () => paused },
      duration: { get: () => duration },
      pause: { value: vi.fn(() => { paused = true; }) },
      play: { value: vi.fn(async () => { paused = false; }) },
    });
    parent.append(el);
    return el;
  };

  it('mutes a live, pauses a recording, leaves the preview, and puts it all back', () => {
    const sheet = document.createElement('div');
    document.body.append(sheet);
    const live = player(document.body, Infinity);
    const replay = player(document.body, 600);
    const preview = player(sheet, 60);
    const { rerender } = renderHook(({ on }) => useQuietPage(on, { current: sheet }), { initialProps: { on: true } });
    expect([live.muted, live.paused]).toEqual([true, false]);
    expect(replay.paused).toBe(true);
    expect([preview.muted, preview.paused]).toEqual([false, false]);

    const reconnected = player(document.body, Infinity);
    reconnected.dispatchEvent(new Event('playing'));
    expect(reconnected.muted).toBe(true);

    rerender({ on: false });
    expect([live.muted, reconnected.muted, replay.paused]).toEqual([false, false, false]);
  });
});
