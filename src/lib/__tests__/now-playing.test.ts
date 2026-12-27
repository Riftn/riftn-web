import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiCall = vi.fn(() => Promise.resolve({ result: true }));
vi.mock('@/lib/api/dehub/core', () => ({
  DEHUB_API_REQUEST_BASE: 'https://api.test',
  apiCall: (...args: unknown[]) => apiCall(...(args as [])),
  getAuthToken: () => 'token',
}));

import {
  _resetNowPlayingForTests,
  getLocalListening,
  getShowListening,
  listenPlaying,
  listenPosition,
  listenStart,
  listenStop,
  mergeShowListening,
} from '../now-playing';

const sentBodies = () => apiCall.mock.calls.map((c) => (c as unknown as [string, { body: Record<string, unknown> }])[1].body);

describe('now playing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    apiCall.mockClear();
    _resetNowPlayingForTests();
  });
  afterEach(() => vi.useRealTimers());

  it('is on unless switched off', () => {
    expect(getShowListening(undefined)).toBe(true);
    expect(getShowListening({ showListening: 'off' })).toBe(false);
    expect(mergeShowListening({ a: '1' }, false)).toEqual({ a: '1', showListening: 'off' });
  });

  it('sends a start once, then only real changes', async () => {
    listenStart('card', { kind: 'song', id: '7', title: 'Night drive' }, { position: 3, duration: 200 });
    listenStart('card', { kind: 'song', id: '7', title: 'Night drive' });
    await vi.advanceTimersByTimeAsync(700);
    expect(sentBodies()).toEqual([{ kind: 'song', id: '7', position: 4, duration: 200, paused: false }]);

    // Normal play doesn't send; a jump does.
    listenPosition('card', 5, 200);
    await vi.advanceTimersByTimeAsync(700);
    expect(apiCall).toHaveBeenCalledTimes(1);
    listenPosition('card', 120, 200);
    await vi.advanceTimersByTimeAsync(700);
    expect(apiCall).toHaveBeenCalledTimes(2);

    listenPlaying('card', false);
    await vi.advanceTimersByTimeAsync(700);
    expect(sentBodies()[2]).toMatchObject({ paused: true });
    expect(getLocalListening()).toMatchObject({ id: '7', paused: true });
  });

  it('gives the same snapshot until something changes (no render loop on profiles)', async () => {
    listenStart('card', { kind: 'song', id: '7', title: 'Night drive' }, { position: 3, duration: 200 });
    const a = getLocalListening();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(getLocalListening()).toBe(a);
    listenPlaying('card', false);
    const b = getLocalListening();
    expect(b).not.toBe(a);
    expect(b).toMatchObject({ paused: true });
    expect(getLocalListening()).toBe(b);
  });

  it('heartbeats every minute while playing', async () => {
    listenStart('radio', { kind: 'radio', id: 'u', title: 'Jazz FM', artist: 'UK' });
    await vi.advanceTimersByTimeAsync(700);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(apiCall).toHaveBeenCalledTimes(2);
    expect(sentBodies()[1]).toMatchObject({ kind: 'radio', title: 'Jazz FM', artist: 'UK' });
  });

  it('ignores a stop from a player that no longer owns it', async () => {
    listenStart('a', { kind: 'song', id: '1' });
    listenStart('b', { kind: 'song', id: '2' });
    listenStop('a');
    await vi.advanceTimersByTimeAsync(700);
    expect(getLocalListening()).toMatchObject({ id: '2' });
    listenStop('b');
    await vi.advanceTimersByTimeAsync(700);
    expect(getLocalListening()).toBeNull();
    expect(sentBodies().at(-1)).toEqual({ stop: true });
  });
});
