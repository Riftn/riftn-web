/**
 * How long a viewer waited for a live's first picture
 * ===================================================
 * One clock per opened live. It starts when the player is asked for, starts
 * over if the broadcast only came on air while the page was already open, and
 * notes a tab that sat in the background, where the browser holds the video
 * back: neither of those is a wait the player caused, and both were being
 * reported as one (a 64 second "start" was a viewer waiting for the streamer).
 *
 * Three events, so the lives that never start are counted too:
 *   live_open   a viewer opened a live (the post page or the swipe view)
 *   live_start  its first picture, with the wait
 *   live_quit   the viewer left before any picture, with how long they waited
 */

export interface LiveStartClock {
  id: string;
  at: number;
  /** The broadcast was on air when the clock last started. */
  live: boolean;
  /** The tab was in the background at some point before the picture. */
  hidden: boolean;
  opened: boolean;
  sent: boolean;
}

/** A viewer who left sooner than this never really opened the live. */
export const MIN_QUIT_MS = 1000;
/** Longer than this and the tab was left open on a dead stream. */
export const MAX_WAIT_MS = 120_000;

const tabHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** The clock for this render: a new one per stream, restarted when it comes on air. */
export function liveStartClock(current: LiveStartClock | null, id: string, liveNow: boolean, now: number): LiveStartClock {
  if (!current || current.id !== id) {
    return { id, at: now, live: liveNow, hidden: tabHidden(), opened: false, sent: false };
  }
  if (liveNow && !current.live && !current.sent) {
    current.at = now;
    current.live = true;
    current.hidden = tabHidden();
  }
  return current;
}

/**
 * Milliseconds from the page's own navigation to now, when this live is the
 * page the viewer landed on (a shared link). Undefined after any in-app
 * navigation, where the time since the tab opened says nothing about the live.
 */
export function coldLandingMs(now: number): number | undefined {
  try {
    const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (!entry?.name) return undefined;
    return new URL(entry.name).pathname === window.location.pathname ? Math.round(now) : undefined;
  } catch {
    return undefined;
  }
}

/** The wait to report for a clock, or null when it is not one worth reporting. */
export function waitedMs(clock: LiveStartClock, now: number): number | null {
  const ms = Math.round(now - clock.at);
  return ms >= 0 && ms <= MAX_WAIT_MS ? ms : null;
}
