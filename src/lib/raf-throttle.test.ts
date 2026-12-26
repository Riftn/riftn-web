import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelFrame, createFrameThrottle, frameAfter } from './raf-throttle';

/** A screen with `hz` pictures a second; counts the ones it is asked for. */
function screen(hz: number) {
  let asked: Array<[number, FrameRequestCallback]> = [];
  let ids = 0;
  let count = 0;
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => { count++; asked.push([++ids, run]); return ids; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { asked = asked.filter(([own]) => own !== id); });
  return {
    run(seconds: number) {
      for (let i = 0; i < hz * seconds; i++) {
        vi.advanceTimersByTime(1000 / hz);
        const now = asked;
        asked = [];
        now.forEach(([, call]) => call(performance.now()));
      }
    },
    get count() { return count; },
  };
}

describe('frames of a moving background', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it.each([[60, 30], [120, 30], [60, 60], [120, 60]])('on a %i Hz screen draws %i a second and asks for few more', (hz, fps) => {
    const view = screen(hz);
    const throttle = createFrameThrottle(fps);
    let drawn = 0;
    const tick = (now: number) => { if (throttle(now)) drawn++; throttle.next(tick); };
    requestAnimationFrame(tick);
    view.run(2);
    expect(drawn / 2).toBeGreaterThan(fps * .9);
    expect(drawn / 2).toBeLessThan(fps * 1.1);
    expect(view.count / drawn).toBeLessThan(hz === 120 ? 2.1 : 1.1);
  });

  it('can be called off asleep and awake', () => {
    const view = screen(60);
    const run = vi.fn();
    const asleep = frameAfter(20, run);
    cancelFrame(asleep);
    view.run(.1);
    const awake = frameAfter(20, run);
    vi.advanceTimersByTime(21);
    cancelFrame(awake);
    view.run(.1);
    expect(run).not.toHaveBeenCalled();
    frameAfter(20, run);
    view.run(.1);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
