/**
 * A live that was on air when its page was refreshed. The server keeps a
 * dropped live open for five minutes, so the same tab can put it back on air
 * instead of losing it. Written as the page goes away and kept per tab: the
 * stream key is never saved, it is asked for again.
 */
const KEY = 'riftn.live-resume';
/** The server's five minutes, less the time it takes to get back on air. */
export const LIVE_RESUME_MS = 4.5 * 60_000;

export interface LiveResume {
  streamId: string;
  tokenId: string;
  /** What was going out, as it stood: a muted mic or closed camera stays off. */
  source: 'camera' | 'screen' | 'capture';
  camera: boolean;
  mic: boolean;
  startedAt: number;
  /** A minted live: its replay is kept whole. */
  whole?: boolean;
  leftAt: number;
}

export function saveLiveResume(live: Omit<LiveResume, 'leftAt'>, now = Date.now()): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...live, leftAt: now })); } catch { /* storage off */ }
}

export function readLiveResume(now = Date.now()): LiveResume | null {
  try {
    const live = JSON.parse(sessionStorage.getItem(KEY) || 'null') as LiveResume | null;
    if (!live?.streamId || !live.tokenId || !(now - live.leftAt < LIVE_RESUME_MS)) return null;
    return live;
  } catch {
    return null;
  }
}

export function clearLiveResume(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* storage off */ }
}
