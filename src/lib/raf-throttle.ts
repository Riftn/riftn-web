/**
 * Frame-rate throttle for ambient render loops.
 * =============================================
 * `requestAnimationFrame` fires at the display's refresh rate — up to 120 Hz on
 * ProMotion iPhones/iPads and 120–144 Hz on gaming displays. The full-screen
 * shader/particle *backgrounds* gain nothing a viewer can perceive above ~60fps,
 * yet every extra frame costs full GPU fill-rate (and, for the CPU particle
 * sims, full main-thread time). On a 120 Hz device that is roughly double the
 * sustained work for no visible benefit — a real, measurable source of device
 * heat and battery drain (an iPhone 15 Pro Max is a 120 Hz panel).
 *
 * Returns a predicate: call it once per rAF tick with that tick's timestamp. It
 * returns true at most ~`fps` times per second. Skip the frame's drawing work
 * when it returns false, but keep the loop scheduled. Animations driven by
 * wall-clock time (THREE `Clock`, `performance.now()` time uniforms) are
 * unaffected in speed — a skipped frame simply lowers the sample rate.
 */
export function createFrameThrottle(fps = 60): FrameThrottle {
  const interval = 1000 / fps;
  // Tolerance so a panel running at exactly the target rate (e.g. a 60 Hz
  // display under a 60 fps cap) isn't nudged down to half-rate by sub-ms jitter:
  // without it a frame arriving at 16.6 ms would miss a 16.667 ms gate and the
  // next chance wouldn't come until ~33 ms, silently halving to 30 fps.
  const threshold = Math.max(interval * 0.5, interval - 4);
  let last = -Infinity;
  const due = (now: number): boolean => {
    if (now - last < threshold) return false;
    last = now;
    return true;
  };
  return Object.assign(due, {
    // Awake just before the frame it is due on. Any earlier and the browser
    // hands out the frame before that one, late, to be skipped after all.
    next: (run: FrameRequestCallback) => frameAfter(fps > 45 ? 0 : interval - 3 - (performance.now() - last), run),
  });
}

export interface FrameThrottle {
  (now: number): boolean;
  /** Asks for the next frame that will be drawn. Call it after the throttle. */
  next: (run: FrameRequestCallback) => number;
}

const asleep = new Map<number, () => void>();
let sleeps = 0;

/**
 * Asks for a frame once `ms` have gone by. Each frame asked for makes the browser
 * go through the page's own work as well, so a scene that would skip a frame
 * had better not ask for it. Call it off with `cancelFrame`.
 */
export function frameAfter(ms: number, run: FrameRequestCallback): number {
  if (ms < 4) return requestAnimationFrame(run);
  // Below zero, apart from the browser's own numbers.
  const id = -(++sleeps);
  const timer = setTimeout(() => {
    const frame = requestAnimationFrame(now => { asleep.delete(id); run(now); });
    asleep.set(id, () => cancelAnimationFrame(frame));
  }, ms);
  asleep.set(id, () => clearTimeout(timer));
  return id;
}

export function cancelFrame(id: number) {
  if (id >= 0) return cancelAnimationFrame(id);
  asleep.get(id)?.();
  asleep.delete(id);
}

/**
 * Seconds a scene has been drawn for. It stands still while the scene does, so
 * a scene that rested goes on where it stopped instead of jumping ahead.
 * Call `tick` once per drawn frame with that frame's timestamp.
 */
export function createSceneClock(): { tick: (now: number) => number; readonly time: number } {
  let time = 0;
  let last: number | undefined;
  return {
    tick(now) {
      if (last !== undefined) time += Math.min(Math.max(now - last, 0), 100) / 1000;
      last = now;
      return time;
    },
    get time() { return time; },
  };
}
