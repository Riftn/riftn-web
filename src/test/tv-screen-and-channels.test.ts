import { describe, expect, it, beforeEach } from 'vitest';
import { isTvBrowserUa, tvGuideHtml, tvScreenDecision, tvViewingHelp } from '../../CLOUDFLARE_WORKER_SEO.js';

it('links to installation instructions in each supported TV guide without mixing languages', () => {
  const guides = ['en', 'es', 'fr', 'nl', 'tr', 'ar'].map(tvViewingHelp);
  expect(new Set(guides).size).toBe(6);
  for (const html of guides) expect(html).toContain('href="https://riftn.com/tv-app"');
  expect(tvViewingHelp('unknown')).toBe('');
});
import { channelGenre, channelThemes, isThemeGroup, themeFilterId, themeOfFilter } from '@/lib/api/live-tv';
import { isTvBrowser, addressFromToken } from '@/lib/tv-browser-pair';
import { getStarredChannelIds, toggleChannelStar, TV_STARRED_KEY } from '@/lib/tv-starred';

const GOOGLE_TV = 'Mozilla/5.0 (Linux; Android 12; Chromecast HD Build/STTE.230615.003; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 GoogleTV';
const FIRE_TV = 'Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7233; wv) AppleWebKit/537.36 (KHTML, like Gecko) Silk/112.3.1 like Chrome/112.0.5615.213 Safari/537.36';
const SAMSUNG_TV = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/76.0.3809.146 TV Safari/537.36';
const LG_TV = 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Safari/537.36 WebAppManager';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const PHONE = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const req = (ua: string, cookie = '') => new Request('https://riftn.com/', { headers: { 'User-Agent': ua, Cookie: cookie } });

describe('TV browsers', () => {
  it('the worker and the page agree on what a TV is', () => {
    for (const ua of [GOOGLE_TV, FIRE_TV, SAMSUNG_TV, LG_TV]) {
      expect(isTvBrowserUa(ua)).toBe(true);
      expect(isTvBrowser(ua)).toBe(true);
    }
    for (const ua of [DESKTOP, PHONE, IPHONE]) {
      expect(isTvBrowserUa(ua)).toBe(false);
      expect(isTvBrowser(ua)).toBe(false);
    }
  });

  it('serves the TV screen at /tv and sends a TV from / to /tv', () => {
    expect(tvScreenDecision(req(GOOGLE_TV), new URL('https://riftn.com/tv'), '/tv')).toEqual({ serve: true, clearFull: false });
    expect(tvScreenDecision(req(GOOGLE_TV), new URL('https://riftn.com/app/tv'), '/app/tv')).toEqual({ serve: true, clearFull: false });
    expect(tvScreenDecision(req(GOOGLE_TV), new URL('https://riftn.com/'), '/')).toEqual({ redirect: '/tv' });
    expect(tvScreenDecision(req(GOOGLE_TV), new URL('https://riftn.com/explore'), '/explore')).toBeNull();
  });

  it('leaves every other browser on the full site', () => {
    expect(tvScreenDecision(req(DESKTOP), new URL('https://riftn.com/tv'), '/tv')).toBeNull();
    expect(tvScreenDecision(req(PHONE), new URL('https://riftn.com/'), '/')).toBeNull();
  });

  it('"Full site" sticks for that TV, and ?lite=1 brings the TV screen back anywhere', () => {
    expect(tvScreenDecision(req(GOOGLE_TV, 'x=1; riftn_tv_full=1'), new URL('https://riftn.com/tv'), '/tv')).toBeNull();
    expect(tvScreenDecision(req(GOOGLE_TV), new URL('https://riftn.com/tv?full=1'), '/tv')).toBeNull();
    expect(tvScreenDecision(req(DESKTOP, 'riftn_tv_full=1'), new URL('https://riftn.com/tv?lite=1'), '/tv')).toEqual({ serve: true, clearFull: true });
  });

  it('reads the account out of a paired session token', () => {
    const payload = btoa(JSON.stringify({ address: '0xABCdef0000000000000000000000000000000001', isMobile: false }));
    expect(addressFromToken(`h.${payload}.s`)).toBe('0xabcdef0000000000000000000000000000000001');
    expect(addressFromToken('not-a-token')).toBeNull();
  });
});

describe('Live TV rows', () => {
  it('puts channels in Movies and Sports by hand tag first, then by name', () => {
    expect(channelGenre('Rotana Cinema')).toBe('movies');
    expect(channelGenre('Film Classici – Pluto TV')).toBe('movies');
    expect(channelGenre('San Marino Rtv Sport')).toBe('sports');
    expect(channelGenre('Glory Kickboxing Poland')).toBe('sports');
    expect(channelGenre('Rai News 24')).toBeNull();
    expect(channelGenre('Canale 21', 'sports')).toBe('sports');
    expect(channelGenre('Sport Movie Night', 'movies')).toBe('movies');
  });

  it('maps group tags onto single themes, and a channel counts under each', () => {
    expect(isThemeGroup('Animation;Kids;Religious')).toBe(true);
    expect(isThemeGroup('News (AR)')).toBe(true);
    expect(isThemeGroup('Italy')).toBe(false);
    expect([...channelThemes({ country: 'Animation;Kids;Religious', genre: null })].sort()).toEqual(['kids', 'religious']);
    expect([...channelThemes({ country: 'Documentaries (EN);Weather', genre: 'movies' })].sort()).toEqual(['education', 'movies', 'news']);
    expect([...channelThemes({ country: 'Italy', genre: 'sports' })]).toEqual(['sports']);
    expect([...channelThemes({ country: 'Italy', genre: null })]).toEqual([]);
  });

  it('keeps the Movies and Sports filter ids and names the rest @theme:', () => {
    expect(themeFilterId('movies')).toBe('@movies');
    expect(themeFilterId('sports')).toBe('@sports');
    expect(themeFilterId('kids')).toBe('@theme:kids');
    expect(themeOfFilter('@movies')).toBe('movies');
    expect(themeOfFilter('@theme:news')).toBe('news');
    expect(themeOfFilter('@theme:nope')).toBeNull();
    expect(themeOfFilter('Music;Religious')).toBeNull();
  });
});

describe('Your channels', () => {
  beforeEach(() => localStorage.removeItem(TV_STARRED_KEY));

  it('stars newest first and unstars', () => {
    expect(toggleChannelStar('a')).toBe(true);
    expect(toggleChannelStar('b')).toBe(true);
    expect(getStarredChannelIds()).toEqual(['b', 'a']);
    expect(toggleChannelStar('a')).toBe(false);
    expect(getStarredChannelIds()).toEqual(['b']);
    expect(JSON.parse(localStorage.getItem(TV_STARRED_KEY) || '[]')).toEqual(['b']);
  });
});

describe('the /tv crawler page channel guide', () => {
  it('names every channel once, under its group, biggest group first', () => {
    const html = tvGuideHtml([
      { name: 'Rai News 24 (1080p)', country: 'Italy' },
      { name: 'Rai News 24 (720p)', country: 'Italy' },
      { name: 'La7', country: 'Italy' },
      { name: 'Relax <TV>', country: 'Lifestyle;Relax' },
      { name: 'Mystery', country: 'Undefined' },
      { name: '', country: 'Italy' },
    ]);
    expect(html).toContain('Channel guide: 4 free live channels in 3 groups');
    expect(html.indexOf('Italy (2)')).toBeLessThan(html.indexOf('Lifestyle, Relax (1)'));
    expect(html).toContain('Rai News 24, La7');
    expect(html).toContain('Relax &lt;TV&gt;');
    expect(html).toContain('Other (1)');
    expect(html).not.toContain('1080p');
  });

  it('adds nothing when the channels could not be read', () => {
    expect(tvGuideHtml(null)).toBe('');
    expect(tvGuideHtml([])).toBe('');
  });
});
