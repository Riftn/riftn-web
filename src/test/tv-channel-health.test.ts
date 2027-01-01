import { describe, expect, it } from 'vitest';
import {
  allowsWeb,
  firstVariant,
  idFromUrl,
  judge,
  parsePlaylist,
  statusFromHttp,
} from '../../supabase/functions/tv-channel-health/playlist';
import { inViewerOrder, viewerCountryOrder, type TVChannel } from '@/lib/api/live-tv';

const PLAYLIST = `#EXTM3U
#EXTINF:-1 tvg-name="BBC News" tvg-logo="https://x/bbc.png" tvg-id="BBCNews.uk" tvg-country="UK" group-title="UK",BBC News Ⓢ
https://a.example/bbc/index.m3u8
#EXTINF:-1 tvg-name="Blocked One" group-title="UK",Blocked One Ⓖ
https://a.example/blocked.m3u8
#EXTINF:-1 tvg-name="Tube" group-title="USA",Tube Ⓨ
https://www.youtube.com/watch?v=1
#EXTINF:-1 tvg-name="Plain" group-title="USA",Plain (720p)
http://a.example/plain.m3u8
#EXTINF:-1 tvg-name="Old Film" group-title="VOD Movies (EN)",Old Film
https://a.example/film.m3u8
#EXTINF:-1 tvg-name="Sky News (1080p)" group-title="News",Sky News
#EXTVLCOPT:http-user-agent=x
https://a.example/sky.m3u8
#EXTINF:-1 tvg-name="BBC News copy" group-title="UK",BBC News
https://a.example/bbc/index.m3u8
`;

describe('Live TV channel check', () => {
  it('reads only live, secure, playable channels from the source', () => {
    const rows = parsePlaylist(PLAYLIST);
    expect(rows.map((r) => r.name)).toEqual(['BBC News', 'Sky News']);
    expect(rows[0]).toMatchObject({ country: 'UK', logo: 'https://x/bbc.png', stream_url: 'https://a.example/bbc/index.m3u8' });
    expect(rows[0].id).toBe(idFromUrl('https://a.example/bbc/index.m3u8'));
    expect(rows[0].id).toMatch(/^ch-[0-9a-z]+$/);
  });

  it('stops at the next channel when a stream URL is missing', () => {
    const rows = parsePlaylist([
      '#EXTINF:-1,Missing',
      '#EXTINF:-1,Actual',
      '#EXTVLCOPT:network-caching=1000',
      'https://example.invalid/actual.m3u8',
    ].join('\n'));
    expect(rows.map(r => r.name)).toEqual(['Actual']);
  });

  it('follows a master playlist to its first variant', () => {
    const body = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nlow/index.m3u8\n';
    expect(firstVariant(body, 'https://a.example/live/master.m3u8')).toBe('https://a.example/live/low/index.m3u8');
    expect(firstVariant('#EXTM3U\n#EXTINF:4,\nseg.ts\n', 'https://a.example/x.m3u8')).toBeNull();
  });

  it('sorts answers into gone, blocked and passing', () => {
    expect([200, 404, 410, 403, 451, 503].map(statusFromHttp)).toEqual(['ok', 'gone', 'gone', 'blocked', 'blocked', 'error']);
    expect(allowsWeb('*', 'https://a.example/x.m3u8')).toBe(true);
    expect(allowsWeb(null, 'https://a.example/x.m3u8')).toBe(false);
    expect(allowsWeb('*', 'http://a.example/x.m3u8')).toBe(false);
  });

  it('switches a live channel off only after three hard failures in a row', () => {
    let row = { is_active: true, auto_state: null as string | null, check_failures: 0 };
    row = judge(row, { status: 'gone', web: false });
    row = judge(row, { status: 'unreachable', web: false });
    expect(row).toEqual({ is_active: true, auto_state: null, check_failures: 2 });
    // A country block or a slow hour is not held against it.
    expect(judge(row, { status: 'blocked', web: false })).toEqual(row);
    expect(judge(row, { status: 'timeout', web: false })).toEqual(row);
    expect(judge(row, { status: 'ok', web: true }).check_failures).toBe(0);
    expect(judge(row, { status: 'gone', web: false })).toEqual({ is_active: false, auto_state: 'off', check_failures: 3 });
  });

  it('brings a channel back when its stream returns', () => {
    expect(judge({ is_active: false, auto_state: 'off', check_failures: 5 }, { status: 'ok', web: false }))
      .toEqual({ is_active: true, auto_state: 'on', check_failures: 0 });
  });

  it('shows a new channel only once it loads and desktop browsers can read it', () => {
    const candidate = { is_active: false, auto_state: 'candidate', check_failures: 0 };
    expect(judge(candidate, { status: 'ok', web: false }).is_active).toBe(false);
    expect(judge(candidate, { status: 'blocked', web: false }).is_active).toBe(false);
    expect(judge(candidate, { status: 'ok', web: true })).toEqual({ is_active: true, auto_state: 'on', check_failures: 0 });
  });

  it('leaves channels switched off by hand alone', () => {
    const manual = { is_active: false, auto_state: null, check_failures: 0 };
    expect(judge(manual, { status: 'ok', web: true })).toEqual(manual);
  });
});

describe('Live TV order', () => {
  const ch = (name: string, country: string, logo: string | null = 'x'): TVChannel =>
    ({ id: name, name, logo, category: 'other', streamUrl: '', country, languages: [], genre: null });

  it('leads with the viewer country, then groups in their language', () => {
    expect(viewerCountryOrder(['en-GB', 'en']).slice(0, 3)).toEqual(['UK', 'News', 'USA']);
    expect(viewerCountryOrder(['it-IT'])).toEqual(['Italy']);
    expect(viewerCountryOrder(['tr'])).toEqual(['Turkey']);
  });

  it('orders the guide for a UK viewer', () => {
    const list = [ch('10 Bold', 'Australia'), ch('Rai 1', 'Italy'), ch('Sky News', 'News'), ch('BBC One', 'UK'), ch('ABC', 'UK', null)];
    expect(inViewerOrder(list, ['en-GB']).map((c) => c.name)).toEqual(['BBC One', 'ABC', 'Sky News', '10 Bold', 'Rai 1']);
  });
});
