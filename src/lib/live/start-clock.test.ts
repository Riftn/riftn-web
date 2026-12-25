import { afterEach, describe, expect, it, vi } from 'vitest';
import { coldLandingMs, liveStartClock, MAX_WAIT_MS, waitedMs } from './start-clock';

afterEach(() => vi.restoreAllMocks());

describe('live start clock', () => {
  it('keeps one clock per stream and starts a new one for the next', () => {
    const first = liveStartClock(null, 'a', true, 100);
    expect(first).toMatchObject({ id: 'a', at: 100, live: true, sent: false, opened: false });
    expect(liveStartClock(first, 'a', true, 900)).toBe(first);
    expect(first.at).toBe(100);
    expect(liveStartClock(first, 'b', true, 900)).toMatchObject({ id: 'b', at: 900 });
  });

  it('starts over when the broadcast comes on air with the page already open', () => {
    const clock = liveStartClock(null, 'a', false, 100);
    liveStartClock(clock, 'a', false, 30_000);
    expect(clock.at).toBe(100);
    liveStartClock(clock, 'a', true, 63_000);
    expect(clock).toMatchObject({ at: 63_000, live: true });
    // On air already: a later render does not move it.
    liveStartClock(clock, 'a', true, 64_000);
    expect(clock.at).toBe(63_000);
  });

  it('does not restart a clock whose picture was already reported', () => {
    const clock = liveStartClock(null, 'a', false, 100);
    clock.sent = true;
    liveStartClock(clock, 'a', true, 5000);
    expect(clock.at).toBe(100);
  });

  it('notes a tab that opened in the background', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    expect(liveStartClock(null, 'a', true, 0).hidden).toBe(true);
  });

  it('reports a wait only when it can mean something', () => {
    const clock = liveStartClock(null, 'a', true, 1000);
    expect(waitedMs(clock, 2840.4)).toBe(1840);
    expect(waitedMs(clock, 1000 + MAX_WAIT_MS + 1)).toBeNull();
    expect(waitedMs(clock, 500)).toBeNull();
  });
});

describe('cold landing', () => {
  const landOn = (url: string | undefined) =>
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue((url ? [{ name: url }] : []) as unknown as PerformanceEntryList);

  it('gives the time since the page opened when the live is the page landed on', () => {
    landOn(`${window.location.origin}${window.location.pathname}?ref=share`);
    expect(coldLandingMs(3271.6)).toBe(3272);
  });

  it('gives nothing after an in-app navigation, or when the browser cannot say', () => {
    landOn(`${window.location.origin}/some/other/page`);
    expect(coldLandingMs(3000)).toBeUndefined();
    landOn(undefined);
    expect(coldLandingMs(3000)).toBeUndefined();
  });
});
