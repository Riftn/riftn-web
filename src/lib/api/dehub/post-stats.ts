import { apiCall, getAuthToken, DEHUB_API_REQUEST_BASE } from './core';
import { getAnonViewerId } from '@/lib/anon-view-id';

/** Still-watching summary for one audience. Percentages are 0-100. */
export interface PostWatchSummary {
  plays: number;
  avgSeconds: number;
  finishedPct: number;
  /** Share of plays still going at 0%, 5% ... 100% of the video. */
  retention: number[];
  /** Point in the video (0-100%) where the most plays stopped. */
  biggestDropAt: number | null;
  biggestDropPct: number;
}

export interface PostStatsBadge {
  /** -1 = no badge, otherwise the ladder index (0 Crab ... 12 Megalodon). */
  tier: number;
  name: string | null;
  people: number;
}

export interface PostStatsSupporter {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
  amount: number;
}

interface InOut { signedIn: number; signedOut: number }

/** Plays (video, audio) or post opens someone stayed on (text, photo). */
export interface PostEngagedTotals {
  sessions: number;
  seconds: number;
  avgSeconds: number;
  /** Share that reached the end, 0-100. */
  finishedPct: number;
}

export interface PostReachRange {
  /** Times the post was on someone's screen. */
  impressions: number;
  /** Views with a known place, the sum of bySource. */
  views: number;
  /** feed, shorts, profile, search, link, notification, chat, community, other. */
  bySource: Record<string, number>;
}

export interface PostStats {
  tokenId: number;
  postedAt: string;
  postType?: string;
  duration: number | null;
  reach: {
    people: number;
    signedIn: number;
    signedOut: number;
    plays: number;
    playsSignedIn: number;
    playsSignedOut: number;
    repeats: number;
    totalViews: number;
    badgeWeight: number;
    agents: number;
    listens: number;
  };
  badges: PostStatsBadge[];
  devices: { ios: number; android: number; web: number; unknown: number };
  hourly: { start: string; signedIn: number[]; signedOut: number[] };
  /** Per UTC day since posting (last 90 at most), oldest first. Missing on older API builds. */
  daily?: {
    days: string[];
    signedIn: number[];
    signedOut: number[];
    /** People who liked that day. */
    likes: number[];
    /** The same likes at badge weight. Missing on older API builds. */
    likesWeighted?: number[];
    tips: number[];
    /** People who first saved its photo that day. Missing on older API builds. */
    downloads?: number[];
  };
  /**
   * Impressions and where views came from, per date range. Counted since
   * `since`. Missing on older API builds.
   */
  /** It has, or had, a cover and title test. Missing on older API builds. */
  tested?: boolean;
  sources?: {
    since: string;
    ranges: Record<'24h' | '7' | '30' | '90' | 'all', PostReachRange>;
    /** Per UTC day, lined up with `daily.days`, for a custom range. Missing on older API builds. */
    daily?: { imp: number[]; src: Record<string, number[]> };
  };
  /**
   * Watch time (video, audio) or read time (text, photo) per range and per
   * day. Read time is counted since `since`. Missing on older API builds.
   */
  engaged?: {
    kind: 'watch' | 'read';
    since: string | null;
    ranges: Record<'24h' | '7' | '30' | '90' | 'all', PostEngagedTotals>;
    daily: { sessions: number[]; seconds: number[]; finished: number[] };
  };
  watching: { all: PostWatchSummary | null; signedIn: PostWatchSummary | null; signedOut: PostWatchSummary | null };
  engagement: {
    /** At badge weight, the number the post's card shows. */
    likes: number;
    /** People who like it, each once. Missing on older API builds. */
    likers?: number | null;
    dislikes: number;
    comments: number;
    saves: number;
    reposts: number;
    quotes: number;
    reactions: Record<string, number>;
    shares: InOut;
    linkClicks: InOut;
    profileTaps: InOut;
    /** People who saved its photo, each once. Missing on older API builds. */
    downloads?: InOut & { people: number };
  };
  followers: { gained: number; viewersWhoFollow: number; viewersNew: number };
  money: { tips: number; tippers: number; ppvBuyers: number; ppvRevenue: number; topSupporters: PostStatsSupporter[] };
  usual: { posts: number; people: number; likes: number; comments: number; reposts: number; saves: number } | null;
  /** The Earnings tab. Missing on older API builds, null when it couldn't be read. */
  earnings?: PostEarnings | null;
  /** Who watched it, week by week. Missing on older API builds. */
  audience?: AudienceWeeks | null;
}

/**
 * Member viewers split by how well they know the creator, per rolling 7-day
 * window ending today (oldest first, so the last entry is the last 7 days).
 * newViewers + returning + regular = every member who viewed that week;
 * followers is the part of them who follow the creator.
 */
export interface AudienceWeeks {
  /** First day of each 7-day window, `YYYY-MM-DD`. */
  weeks: string[];
  /** First time viewing any of the creator's posts. */
  newViewers: number[];
  /** Viewed before, but not in 3 of the last 4 weeks. */
  returning: number[];
  /** Viewed in 3 or more of the last 4 weeks, this one included. */
  regular: number[];
  followers: number[];
}

export interface PostEarningsTotals {
  tips: number;
  ppv: number;
  ads: number;
  fractionSales: number;
  gross: number;
  fees: number;
  holders: number;
  net: number;
}

export interface PostEarningsMove {
  kind: 'tip' | 'ppv' | 'ad' | 'fraction_sale' | 'holders';
  /** Tokens; negative for money out (holder payouts). */
  amount: number;
  at: string;
  from: string | null;
  username: string | null;
  displayName: string | null;
  /** Holder payouts: how many holders shared that earning. */
  holders?: number;
}

/** Money on one post, in tokens. Per-day series line up with `daily.days`. */
export interface PostEarnings {
  totals: PostEarningsTotals;
  daily: { tips: number[]; ppv: number[]; ads: number[]; fractionSales: number[]; fees: number[]; holders: number[] };
  /** Fractions the post is split into. */
  supply: number;
  /** Different people who paid: tipped, unlocked or bought fractions. */
  payers: number;
  moves: PostEarningsMove[];
}

export interface BestTimes {
  days: number;
  total: number;
  /** 7 rows, Sunday first, of 24 hourly counts, in UTC. */
  grid: number[][];
}

export async function getPostStats(tokenId: string | number): Promise<PostStats> {
  const res = await apiCall<{ result: PostStats }>(`/api/post-stats/${encodeURIComponent(String(tokenId))}`, { requiresAuth: true });
  return res.result;
}

export async function getBestTimes(): Promise<BestTimes> {
  const res = await apiCall<{ result: BestTimes }>('/api/post-stats/best-times', { requiresAuth: true });
  return res.result;
}

export interface WeekDay {
  /** Local day, `YYYY-MM-DD`. */
  date: string;
  tips: number;
  /** Tokens received in tips (exact). */
  tipAmount: number;
  likes: number;
  views: number;
}

export type WeekTotals = Omit<WeekDay, 'date'>;

export type ActivityMetric = 'views' | 'likes' | 'tips';
export interface ActivityPost {
  tokenId: number;
  name: string;
  postType: string | null;
  views: number;
  likes: number;
  tips: number;
}
export interface MyActivity {
  range: { from: string; to: string };
  previousRange: { from: string; to: string };
  days: Array<WeekDay & { top: Partial<Record<ActivityMetric, number>> }>;
  previousDays: WeekDay[];
  totals: WeekTotals;
  previous: WeekTotals;
  /** Views per local hour (24). */
  viewHours: number[];
  posts: ActivityPost[];
}

/** Views, likes and tips per local day (92 days at most), with the posts behind them. */
export async function getMyActivity(range: { from: string; to: string }, timeZone: string): Promise<MyActivity> {
  const qs = new URLSearchParams({ from: range.from, to: range.to, tz: timeZone });
  const res = await apiCall<{ result: MyActivity }>(`/api/post-stats/activity?${qs.toString()}`, { requiresAuth: true });
  return res.result;
}

/**
 * Earnings > Audience: your member viewers per week, new, returning, regular
 * and followers. Null while the server doesn't have it yet.
 */
export async function getMyAudience(timeZone: string, weeks = 12): Promise<AudienceWeeks | null> {
  try {
    const res = await apiCall<{ result: AudienceWeeks }>(`/api/post-stats/audience?tz=${encodeURIComponent(timeZone)}&weeks=${weeks}`, { requiresAuth: true });
    return res.result?.weeks ? res.result : null;
  } catch (err) {
    const status = (err as { httpStatus?: number })?.httpStatus;
    if (status === 400 || status === 404) return null;
    throw err;
  }
}

/**
 * Fire-and-forget POST that survives the page closing (keepalive), signed in or
 * signed out. Stats are never worth an error the person can see.
 */
export function sendPostStatsBeacon(path: 'watch-time' | 'event', body: Record<string, unknown>): void {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-viewer-id': getAnonViewerId() };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    void fetch(`${DEHUB_API_REQUEST_BASE}/api/post-stats/${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Deliberately silent.
  }
}

export type PostEventType = 'share' | 'link' | 'profile';

export function reportPostEvent(tokenId: string | number | null | undefined, type: PostEventType): void {
  const id = Number(tokenId);
  if (!Number.isInteger(id) || id <= 0) return;
  sendPostStatsBeacon('event', { tokenId: id, type });
}

/**
 * Someone saved a post's photo. The server counts each person once (signed out:
 * this browser's anonymous id) and skips the creator's own saves.
 */
export function reportPostDownload(tokenId: string | number | null | undefined): void {
  const id = Number(tokenId);
  if (!Number.isInteger(id) || id <= 0) return;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-viewer-id': getAnonViewerId() };
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    void fetch(`${DEHUB_API_REQUEST_BASE}/api/post-stats/download`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ tokenId: id }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // A lost tally, never the viewer's problem.
  }
}

// Pre-rendered copies must carry the same HD creator ending as device exports.
const DOWNLOAD_ENDING_VERSION = 2;

export type DownloadCopyReply =
  | { kind: 'ready'; url: string; bytes: number | null }
  | { kind: 'building' }
  | { kind: 'unavailable' };

/**
 * Asks the server for the post's ready-made download copy (the video with the
 * creator ending already on it). 'unavailable' covers gated posts (403), posts
 * with no video (404), a failed build and any other answer: the caller then
 * makes the copy on the device instead. Network errors throw.
 */
export async function requestDownloadCopy(tokenId: string | number, signal?: AbortSignal): Promise<DownloadCopyReply> {
  const id = Number(tokenId);
  if (!Number.isInteger(id) || id <= 0) return { kind: 'unavailable' };
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'x-viewer-id': getAnonViewerId() };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${DEHUB_API_REQUEST_BASE}/api/post-stats/download-copy`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ tokenId: id, endingVersion: DOWNLOAD_ENDING_VERSION }),
    signal,
  });
  if (!res.ok) return { kind: 'unavailable' };
  const body = await res.json().catch(() => null) as { status?: boolean; endingVersion?: number; state?: string; url?: unknown; bytes?: unknown } | null;
  if (!body || body.status !== true || body.endingVersion !== DOWNLOAD_ENDING_VERSION) return { kind: 'unavailable' };
  if (body.state === 'ready' && typeof body.url === 'string' && body.url) {
    const bytes = typeof body.bytes === 'number' && Number.isFinite(body.bytes) && body.bytes > 0 ? body.bytes : null;
    return { kind: 'ready', url: body.url, bytes };
  }
  if (body.state === 'building') return { kind: 'building' };
  return { kind: 'unavailable' };
}
