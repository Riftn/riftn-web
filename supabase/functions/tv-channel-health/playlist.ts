// Pure helpers for the Live TV channel checker: reading the source playlist
// and judging one probe. No Deno or network here, so tests can import it.

export interface SourceChannel {
  id: string;
  name: string;
  logo: string | null;
  country: string;
  stream_url: string;
}

/** Same hash the web client uses for a playlist row, so ids line up. */
export function idFromUrl(url: string): string {
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = ((hash << 5) - hash) + url.charCodeAt(i);
    hash = hash & hash;
  }
  return `ch-${Math.abs(hash).toString(36)}`;
}

// Free-TV marks: Ⓖ geo-blocked, Ⓨ YouTube, Ⓣ Twitch, Ⓢ standard definition.
const MARKS = /\s*[ⒼⓎⓉⓈ]/g;

export function usableStream(url: string, title: string): boolean {
  const lower = url.toLowerCase();
  if (!url.startsWith('https://')) return false;
  if (!lower.includes('.m3u8')) return false;
  if (/youtube\.com|youtu\.be|twitch\.tv|dailymotion\.com/.test(lower)) return false;
  if (/[ⒼⓎⓉ]/.test(title)) return false;
  return true;
}

/** Channels in an M3U playlist. Video-on-demand groups are left out. */
export function parsePlaylist(content: string): SourceChannel[] {
  const lines = content.split('\n');
  const out: SourceChannel[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('#EXTINF:')) continue;
    let url = '';
    for (let j = i + 1; j < lines.length && j < i + 4; j++) {
      const next = lines[j].trim();
      if (next.startsWith('#EXTINF:')) break;
      if (next && !next.startsWith('#')) { url = next; break; }
    }
    const title = line.match(/,(.+)$/)?.[1] ?? '';
    const name = (line.match(/tvg-name="([^"]+)"/)?.[1] ?? title)
      .replace(MARKS, '')
      .replace(/\s*\(\d+p\)/gi, '')
      .trim();
    const country = line.match(/group-title="([^"]+)"/)?.[1] ?? 'Other';
    if (!url || !name || seen.has(url)) continue;
    if (/^VOD\b/i.test(country)) continue;
    if (!usableStream(url, title)) continue;
    seen.add(url);
    out.push({
      id: idFromUrl(url),
      name,
      logo: line.match(/tvg-logo="([^"]+)"/)?.[1] || null,
      country,
      stream_url: url,
    });
  }
  return out;
}

/** First variant or media playlist a master playlist points at, if any. */
export function firstVariant(body: string, base: string): string | null {
  const lines = body.split('\n').map((l) => l.trim());
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('#EXT-X-STREAM-INF')) continue;
    const next = lines.slice(i + 1).find((l) => l && !l.startsWith('#'));
    if (!next) return null;
    try { return new URL(next, base).toString(); } catch { return null; }
  }
  return null;
}

export type ProbeStatus =
  | 'ok'
  | 'gone'        // answered, and the stream is not there (404, 410, not a playlist)
  | 'unreachable' // no answer at all: DNS, refused, TLS
  | 'blocked'     // 401, 403, 451: often a country rule, so never held against it
  | 'timeout'
  | 'error';      // 5xx and anything else: may be a bad hour

export interface Probe {
  status: ProbeStatus;
  /** A browser on riftn.com may read the playlist (needed by desktop players). */
  web: boolean;
}

export function statusFromHttp(code: number): ProbeStatus {
  if (code >= 200 && code < 300) return 'ok';
  if (code === 404 || code === 410) return 'gone';
  if (code === 401 || code === 403 || code === 451) return 'blocked';
  return 'error';
}

export function allowsWeb(allowOrigin: string | null, url: string): boolean {
  if (!url.startsWith('https://')) return false;
  const v = (allowOrigin || '').trim();
  return v === '*' || v === 'https://riftn.com';
}

/** Only a stream that is plainly gone or unreachable counts against a channel. */
export const isHardFailure = (s: ProbeStatus) => s === 'gone' || s === 'unreachable';

export interface ChannelState {
  is_active: boolean;
  /** null: added by hand or before the checker. candidate: from the source, never shown. on/off: set by the checker. */
  auto_state: string | null;
  check_failures: number;
}

export interface Verdict {
  is_active: boolean;
  auto_state: string | null;
  check_failures: number;
}

export const FAILURES_TO_SWITCH_OFF = 3;

/** What one probe does to a channel. */
export function judge(row: ChannelState, probe: Probe): Verdict {
  if (probe.status === 'ok') {
    if (row.auto_state === 'candidate') {
      // New channels only go live when desktop browsers can play them too.
      return probe.web
        ? { is_active: true, auto_state: 'on', check_failures: 0 }
        : { is_active: false, auto_state: 'candidate', check_failures: 0 };
    }
    if (row.auto_state === 'off') return { is_active: true, auto_state: 'on', check_failures: 0 };
    return { is_active: row.is_active, auto_state: row.auto_state, check_failures: 0 };
  }
  if (!isHardFailure(probe.status)) {
    return { is_active: row.is_active, auto_state: row.auto_state, check_failures: row.check_failures };
  }
  const failures = row.check_failures + 1;
  if (row.is_active && failures >= FAILURES_TO_SWITCH_OFF) {
    return { is_active: false, auto_state: 'off', check_failures: failures };
  }
  return { is_active: row.is_active, auto_state: row.auto_state, check_failures: failures };
}
