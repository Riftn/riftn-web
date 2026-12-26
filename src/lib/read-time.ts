/**
 * Read time for post stats
 * ========================
 * Text and photo posts have no player, so "watch time" for them is the time
 * someone spends on the post page and how far down the post they got. It goes
 * to the same /api/post-stats/watch-time endpoint with `kind: 'read'`:
 * `seconds` = time on the page, `position` = furthest percent of the post seen.
 *
 * A second only counts while the tab is showing and the person did something
 * (scroll, tap, key, mouse) in the last minute, so a tab left open overnight
 * isn't an hour of reading. Opens under two seconds aren't sent at all.
 *
 * The post's body is the element marked `[data-read-body]` on the post page.
 */

import { useEffect } from 'react';
import { sendPostStatsBeacon } from '@/lib/api/dehub/post-stats';

const REPORT_EVERY_MS = 15_000;
const IDLE_AFTER_MS = 60_000;
const MIN_SECONDS = 2;

function newSessionId(): string {
  try {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
  } catch {
    return Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
  }
}

/** Percent (0-100) of `rect` that sits above the bottom of the screen. */
export function seenPercent(rect: { top: number; height: number }, viewportHeight: number): number {
  if (!(rect.height > 0)) return 100;
  const seen = Math.min(rect.height, Math.max(0, viewportHeight - rect.top));
  return Math.round((seen / rect.height) * 100);
}

export interface ReadSession {
  tokenId: number;
  sessionId: string;
  seconds: number;
  maxPct: number;
  sentSeconds: number;
  sentPct: number;
}

/** The report to send for a session now, or null when there's nothing new. */
export function readReport(s: ReadSession) {
  if (s.seconds < MIN_SECONDS) return null;
  if (s.seconds === s.sentSeconds && s.maxPct === s.sentPct) return null;
  return { tokenId: s.tokenId, sessionId: s.sessionId, seconds: s.seconds, position: s.maxPct, duration: 100, kind: 'read' as const };
}

/** Measure time on a text or photo post page while `enabled`. */
export function useReadTime(tokenId: string | number | null | undefined, enabled: boolean): void {
  useEffect(() => {
    const id = Number(tokenId);
    if (!enabled || !Number.isFinite(id) || id <= 0 || typeof window === 'undefined') return;
    const s: ReadSession = { tokenId: id, sessionId: newSessionId(), seconds: 0, maxPct: 0, sentSeconds: 0, sentPct: 0 };
    let lastActive = Date.now();
    let lastSent = Date.now();

    const measure = () => {
      const body = document.querySelector('[data-read-body]');
      if (!body) return;
      const pct = seenPercent(body.getBoundingClientRect(), window.innerHeight);
      if (pct > s.maxPct) s.maxPct = pct;
    };
    const flush = () => {
      const body = readReport(s);
      if (!body) return;
      s.sentSeconds = s.seconds;
      s.sentPct = s.maxPct;
      lastSent = Date.now();
      sendPostStatsBeacon('watch-time', body);
    };
    const active = () => { lastActive = Date.now(); };
    const onScroll = () => { active(); measure(); };
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };

    const tick = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastActive > IDLE_AFTER_MS) return;
      s.seconds += 1;
      measure();
      if (Date.now() - lastSent >= REPORT_EVERY_MS) flush();
    }, 1000);

    const opts: AddEventListenerOptions = { passive: true, capture: true };
    window.addEventListener('scroll', onScroll, opts);
    for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'] as const) window.addEventListener(e, active, opts);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    // First look once the page has laid out.
    const first = window.setTimeout(measure, 600);

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(first);
      window.removeEventListener('scroll', onScroll, opts);
      for (const e of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'] as const) window.removeEventListener(e, active, opts);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [tokenId, enabled]);
}
