import { describe, expect, it, vi } from 'vitest';
import { readTrafficSources, referrerName, summariseTraffic, trafficDay, trafficSource } from '../../server/traffic-sources.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const row = (count: number, userAgent: string, extra = {}) => ({
  count, dimensions: { userAgent, verifiedBotCategory: '', clientCountryName: 'GB', clientAsn: '2856', ...extra },
});

describe('naming who asked for a page', () => {
  it.each([
    ['Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)', 'ai', "ChatGPT's crawler (GPTBot)"],
    ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'search', "Google's search crawler"],
    ['meta-externalagent/1.1', 'ai', "Meta's AI crawler"],
    ['Mozilla/5.0 HeadlessChrome/140.0', 'script', "Automated browsers, Riftn's own testing included"],
    ['', 'script', 'Scripts'],
    ['SomethingBot/1.0', 'bot', 'Other bots that say who they are'],
    [CHROME, 'browser', 'Normal-looking browsers'],
  ])('%s', (userAgent, group, name) => {
    expect(trafficSource({ userAgent, clientAsn: '2856' })).toEqual({ group, name });
  });

  it('does not call a browser on a Google Cloud server Google Search', () => {
    expect(trafficSource({ userAgent: CHROME, clientAsn: '396982' }).group).toBe('server');
  });
});

it.each([['gemini.google.com', 'Other AI assistants'], ['google.co.uk', 'Google'], ['chatgpt.com', 'ChatGPT'], ['notgoogle.com', 'Other websites'], ['www.riftn.com', null], ['', null]])(
  'a click from %s', (host, name) => expect(referrerName(host)).toBe(name),
);

describe('a bot that is not on the list', () => {
  it('is named only when Cloudflare verified it', () => {
    const ua = 'Mozilla/5.0 (compatible; NewsyBot/2.0; +https://newsy.example/bot)';
    expect(trafficSource({ userAgent: ua, verifiedBotCategory: 'Search Engine Crawler' })).toEqual({ name: 'NewsyBot', group: 'bot' });
    expect(trafficSource({ userAgent: ua, verifiedBotCategory: '' }).name).toBe('Other bots that say who they are');
  });
});

describe('one day of traffic', () => {
  it('adds the zones up and gives away no visitor detail', () => {
    const out = summariseTraffic('2026-12-20', [
      { total: [{ sum: { pageViews: 100 } }], withNetwork: true, rows: [row(60, 'GPTBot/1.2'), row(40, CHROME)], guides: [row(25, 'GPTBot/1.2')],
        arrivals: [['www.google.com', 9], ['riftn.com', 50], ['someones-private-wiki.net', 3]].map(([clientRefererHost, count]) => ({ count, dimensions: { clientRefererHost } })) },
      { total: [{ sum: { pageViews: 10 } }], withNetwork: true, rows: [row(10, CHROME, { clientCountryName: 'TR' })], guides: [], arrivals: [] },
    ]);
    expect(out).toMatchObject({ pageViews: 110, counted: 110, networksChecked: true });
    expect(out.sources).toEqual([
      { name: "ChatGPT's crawler (GPTBot)", group: 'ai', views: 60, guideViews: 25 },
      { name: 'Normal-looking browsers', group: 'browser', views: 50, guideViews: 0 },
    ]);
    expect(out.browserCountries).toEqual([{ code: 'GB', views: 40 }, { code: 'TR', views: 10 }]);
    expect(out.arrivals).toEqual([{ from: 'Google', views: 9 }, { from: 'Other websites', views: 3 }]);
    expect(JSON.stringify(out)).not.toMatch(/Mozilla|2856|wiki/);
  });

  it('still answers when networks cannot be read, and says so', async () => {
    const run = vi.fn(async (query: string) => {
      if (query.includes('clientAsn')) throw new Error('unknown field "clientAsn"');
      return { body: { data: { viewer: { zones: [{ total: [], rows: [row(5, CHROME)] }] } } } };
    });
    const out = await readTrafficSources(trafficDay('2026-12-20', Date.parse('2026-12-21'))!, ['z'], run);
    expect(out).toMatchObject({ counted: 5, networksChecked: false });
  });

  it('leaves out every field the plan refuses, and asks for it only once', async () => {
    const run = vi.fn(async (query: string) => {
      for (const field of ['clientRefererHost', 'clientAsn']) {
        if (query.includes(field)) throw new Error(`zone 'x' does not have access to the field '${field.toLowerCase()}' from the path`);
      }
      return { body: { data: { viewer: { zones: [{ total: [], rows: [row(5, CHROME)] }] } } } };
    });
    const day = trafficDay('2026-12-20', Date.parse('2026-12-21'))!;
    expect(await readTrafficSources(day, ['plan'], run)).toMatchObject({ counted: 5, networksChecked: false, arrivalsChecked: false, arrivals: [] });
    expect(run).toHaveBeenCalledTimes(3);
    await readTrafficSources(day, ['plan'], run);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it('reads several days at once while it is still learning what is refused', async () => {
    const run = vi.fn(async (query: string) => {
      await Promise.resolve();
      for (const field of ['clientRefererHost', 'clientAsn']) if (query.includes(field)) throw new Error(`no access to '${field}'`);
      return { body: { data: { viewer: { zones: [{ total: [], rows: [row(5, CHROME)] }] } } } };
    });
    const day = trafficDay('2026-12-20', Date.parse('2026-12-21'))!;
    const days = await Promise.all([1, 2, 3, 4].map(() => readTrafficSources(day, ['at once'], run)));
    expect(days.map((d) => d.counted)).toEqual([5, 5, 5, 5]);
  });

  it('passes a rate limit on instead of asking twice', async () => {
    const run = vi.fn(async () => { throw new Error('rate limiter budget depleted'); });
    await expect(readTrafficSources(trafficDay('2026-12-20', Date.parse('2026-12-21'))!, ['z'], run)).rejects.toThrow('budget');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('only takes real days it can still read', () => {
    const now = Date.parse('2026-12-24T10:00:00Z');
    expect(trafficDay('2026-12-24', now)?.until).toBe('2026-12-25T00:00:00.000Z');
    for (const bad of ['2026-12-25', '2026-10-01', '2026-02-31', '', null]) expect(trafficDay(bad as string, now)).toBeNull();
  });
});
